// Pruebas de la bandeja de ejemplo: reproduce las reglas del servidor MCP v1.1.0 (doc 26 §6).
import { describe, expect, it } from "vitest";
import { ErrorFuente } from "@/datos/errores";
import { crearFuenteBandejaMock } from "@/datos/mock/bandeja";
import type { EventoBandeja } from "@/datos/tipos";

// Fecha «de hoy» fija para que los datos de ejemplo sean siempre los mismos.
const AHORA = new Date("2026-11-27T10:00:00.000Z");
const nueva = () => crearFuenteBandejaMock({ latenciaMs: 0, ahora: () => AHORA });
const enMinutos = (m: number) => new Date(AHORA.getTime() + m * 60_000).toISOString();

describe("bandeja de ejemplo", () => {
  it("lista las publicaciones (las más recientes primero) con 3 pendientes de aprobación", async () => {
    const lista = await nueva().listar();
    expect(lista).toHaveLength(7);
    expect(lista.filter((p) => p.estado === "pending_approval")).toHaveLength(3);
    const fechas = lista.map((p) => Date.parse(p.creadaEn));
    expect(fechas).toEqual([...fechas].sort((a, b) => b - a));
  });

  it("editar sube la versión, guarda el historial y avisa en tiempo real", async () => {
    const f = nueva();
    const eventos: EventoBandeja[] = [];
    f.suscribir((e) => eventos.push(e));
    const editada = await f.editar("j-8f2a", 1, { texto: "Texto nuevo #a" });
    expect(editada.version).toBe(2);
    expect(editada.ediciones.at(-1)).toMatchObject({ campo: "texto", a: "Texto nuevo #a" });
    expect(eventos.map((e) => e.tipo)).toEqual(["job.updated"]);
  });

  it("editar con una versión antigua da un conflicto (412) con la versión actual", async () => {
    const f = nueva();
    await f.editar("j-8f2a", 1, { texto: "Uno" });
    await expect(f.editar("j-8f2a", 1, { texto: "Dos" })).rejects.toMatchObject({
      codigo: "version",
      detalle: { versionActual: 2 },
    });
  });

  it("revalida las reglas al editar (máximo de caracteres y fecha)", async () => {
    const f = nueva();
    await expect(f.editar("j-8f2a", 1, { texto: "a".repeat(2201) })).rejects.toMatchObject({
      codigo: "validacion",
    });
    await expect(f.editar("j-8f2a", 1, { publicarEn: enMinutos(1) })).rejects.toMatchObject({
      codigo: "validacion",
    });
  });

  it("solo se puede editar, aprobar o rechazar lo que está pendiente de aprobación (409)", async () => {
    const f = nueva();
    await expect(f.editar("j-1d04", 3, { texto: "x" })).rejects.toMatchObject({ codigo: "estado" });
    await expect(f.aprobar("j-3a77", 3, { ahora: false })).rejects.toMatchObject({
      codigo: "estado",
    });
    await expect(f.rechazar("j-0c52", 2, "motivo")).rejects.toMatchObject({ codigo: "estado" });
  });

  it("aprobar pasa a «pending»; con una fecha a menos de 2 minutos exige «publicar ya»", async () => {
    const f = nueva();
    await f.editar("j-8f2a", 1, { publicarEn: enMinutos(60) });
    const ok = await f.aprobar("j-8f2a", 2, { ahora: false });
    expect(ok.estado).toBe("pending");
    expect(ok.aprobadaPor).toBe("Titular");

    // Una publicación cuya fecha ya está muy próxima: se simula con «ahora» cercano a su fecha.
    let reloj = AHORA;
    const g = crearFuenteBandejaMock({ latenciaMs: 0, ahora: () => reloj });
    reloj = new Date(Date.parse((await g.obtener("j-8f2a")).publicarEn) - 30_000); // faltan 30 s
    await expect(g.aprobar("j-8f2a", 1, { ahora: false })).rejects.toMatchObject({
      codigo: "fecha_proxima",
    });
    const ahora = await g.aprobar("j-8f2a", 1, { ahora: true });
    expect(ahora.estado).toBe("pending");
  });

  it("rechazar exige un motivo y lo guarda", async () => {
    const f = nueva();
    await expect(f.rechazar("j-8f2a", 1, "   ")).rejects.toBeInstanceOf(ErrorFuente);
    const r = await f.rechazar("j-8f2a", 1, "Falta el logotipo");
    expect(r).toMatchObject({ estado: "rejected", rechazoMotivo: "Falta el logotipo" });
  });

  it("devuelve copias: modificar lo recibido no altera el estado interno", async () => {
    const f = nueva();
    const lista = await f.listar();
    lista[0]!.texto = "manipulado";
    expect((await f.listar())[0]!.texto).not.toBe("manipulado");
  });

  it("las ayudas del modo demo provocan un cambio ajeno y una propuesta nueva", async () => {
    const f = nueva();
    f.demo?.simularCambioAjeno("j-8f2a");
    expect((await f.obtener("j-8f2a")).version).toBe(2);
    f.demo?.simularNuevaPropuesta();
    expect(await f.listar()).toHaveLength(8);
  });

  it("deshacer la aprobación: «pending» vuelve a «pending_approval», sube la versión y se puede editar y aprobar otra vez", async () => {
    const f = nueva();
    const eventos: EventoBandeja[] = [];
    f.suscribir((e) => eventos.push(e));
    const aprobada = await f.aprobar("j-8f2a", 1, { ahora: false });
    const devuelta = await f.deshacerAprobacion("j-8f2a", aprobada.version);
    expect(devuelta.estado).toBe("pending_approval");
    expect(devuelta.version).toBe(aprobada.version + 1);
    expect(devuelta.aprobadaPor).toBeUndefined();
    expect(eventos.map((e) => e.tipo)).toEqual(["job.status_changed", "job.status_changed"]);
    const editada = await f.editar("j-8f2a", devuelta.version, { texto: "Corregido #a" });
    const otraVez = await f.aprobar("j-8f2a", editada.version, { ahora: false });
    expect(otraVez.estado).toBe("pending");
  });

  it("deshacer solo vale mientras está en cola: pendiente, rechazada o publicada dan error de estado; versión vieja, de versión", async () => {
    const f = nueva();
    await expect(f.deshacerAprobacion("j-8f2a", 1)).rejects.toMatchObject({ codigo: "estado" }); // sin aprobar
    await expect(f.deshacerAprobacion("j-1d04", 3)).rejects.toMatchObject({ codigo: "estado" }); // publicada
    await expect(f.deshacerAprobacion("j-3a77", 1)).rejects.toMatchObject({ codigo: "version" }); // en cola, versión vieja
    await expect(f.deshacerAprobacion("no-existe", 1)).rejects.toMatchObject({
      codigo: "no_existe",
    });
  });

  it("reabrir un rechazo: «rejected» vuelve a «pending_approval» sin motivo, sube la versión y se puede aprobar", async () => {
    const f = nueva();
    const rechazada = await f.rechazar("j-8f2a", 1, "Me equivoqué");
    expect(rechazada.rechazoMotivo).toBe("Me equivoqué");
    const reabierta = await f.reabrir("j-8f2a", rechazada.version);
    expect(reabierta.estado).toBe("pending_approval");
    expect(reabierta.version).toBe(rechazada.version + 1);
    expect(reabierta.rechazadaPor).toBeUndefined();
    expect(reabierta.rechazoMotivo).toBeUndefined();
    expect((await f.aprobar("j-8f2a", reabierta.version, { ahora: false })).estado).toBe("pending");
  });

  it("reintentar un fallo: «failed» vuelve a «pending_approval» sin error y sube la versión; solo vale desde «failed»", async () => {
    const f = nueva();
    const fallida = (await f.listar()).find((p) => p.estado === "failed")!;
    const r = await f.reintentar(fallida.id, fallida.version);
    expect(r.estado).toBe("pending_approval");
    expect(r.version).toBe(fallida.version + 1);
    expect(r.error).toBeUndefined();
    await expect(f.reintentar("j-8f2a", 1)).rejects.toMatchObject({ codigo: "estado" }); // pendiente
    await expect(f.reintentar("j-1d04", 3)).rejects.toMatchObject({ codigo: "estado" }); // publicada
    await expect(f.reintentar("no-existe", 1)).rejects.toMatchObject({ codigo: "no_existe" });
  });

  it("reabrir solo vale desde «rejected»: pendiente, en cola y publicada dan error de estado; versión vieja, de versión", async () => {
    const f = nueva();
    await expect(f.reabrir("j-8f2a", 1)).rejects.toMatchObject({ codigo: "estado" }); // pendiente
    await expect(f.reabrir("j-1d04", 3)).rejects.toMatchObject({ codigo: "estado" }); // publicada
    await expect(f.reabrir("j-3a77", 1)).rejects.toMatchObject({ codigo: "estado" }); // en cola
    const rechazada = await f.rechazar("j-8f2a", 1, "No");
    await expect(f.reabrir("j-8f2a", rechazada.version - 1)).rejects.toMatchObject({
      codigo: "version",
    });
    await expect(f.reabrir("no-existe", 1)).rejects.toMatchObject({ codigo: "no_existe" });
  });

  it("si se deshace antes de que el planificador la publique («publicar ya»), NO se publica", async () => {
    const f = nueva();
    const aprobada = await f.aprobar("j-8f2a", 1, { ahora: true });
    await f.deshacerAprobacion("j-8f2a", aprobada.version);
    await new Promise((r) => setTimeout(r, 2100));
    expect((await f.obtener("j-8f2a")).estado).toBe("pending_approval");
  });

  describe("papelera", () => {
    it("enviar a la papelera no borra: guarda desde cuándo y en qué estado estaba, sube la versión y avisa", async () => {
      const f = nueva();
      const eventos: EventoBandeja[] = [];
      f.suscribir((e) => eventos.push(e));
      const p = await f.enviarAPapelera("j-8f2a", 1);
      expect(p.version).toBe(2);
      expect(p.estado).toBe("pending_approval");
      expect(p.enPapelera).toEqual({
        desde: AHORA.toISOString(),
        estadoAnterior: "pending_approval",
      });
      expect(eventos.map((e) => e.tipo)).toEqual(["job.updated"]);
      expect((await f.listar()).find((x) => x.id === "j-8f2a")?.enPapelera).toBeDefined();
    });

    it("vale para pendientes, en cola, rechazadas, fallidas y publicadas", async () => {
      const f = nueva();
      const lista = await f.listar();
      for (const estado of [
        "pending_approval",
        "pending",
        "rejected",
        "failed",
        "published",
      ] as const) {
        const x = lista.find((y) => y.estado === estado)!;
        await expect(f.enviarAPapelera(x.id, x.version), estado).resolves.toBeDefined();
      }
    });

    it("no se puede enviar dos veces ni con una versión vieja", async () => {
      const f = nueva();
      await expect(f.enviarAPapelera("j-8f2a", 99)).rejects.toMatchObject({ codigo: "version" });
      const p = await f.enviarAPapelera("j-8f2a", 1);
      await expect(f.enviarAPapelera("j-8f2a", p.version)).rejects.toMatchObject({
        codigo: "estado",
      });
      await expect(f.enviarAPapelera("no-existe", 1)).rejects.toMatchObject({
        codigo: "no_existe",
      });
    });

    it("lo que está en la papelera no se edita, aprueba, rechaza ni deshace", async () => {
      const f = nueva();
      await f.enviarAPapelera("j-8f2a", 1);
      await expect(f.editar("j-8f2a", 2, { texto: "x" })).rejects.toMatchObject({
        codigo: "estado",
      });
      await expect(f.aprobar("j-8f2a", 2, { ahora: false })).rejects.toMatchObject({
        codigo: "estado",
      });
      await expect(f.rechazar("j-8f2a", 2, "no")).rejects.toMatchObject({ codigo: "estado" });
    });

    it("una publicación EN COLA enviada a la papelera ya NO se publica aunque llegue su hora", async () => {
      const f = nueva();
      const ap = await f.aprobar("j-8f2a", 1, { ahora: true }); // «publicar ya»: se publicaría en ~1,8 s
      await f.enviarAPapelera("j-8f2a", ap.version);
      await new Promise((r) => setTimeout(r, 2100));
      const x = await f.obtener("j-8f2a");
      expect(x.estado).toBe("pending");
      expect(x.enPapelera).toBeDefined();
    });

    it("restaurar: recupera su estado; si estaba EN COLA vuelve como «pendiente de aprobación» (hay que aprobarla otra vez)", async () => {
      const f = nueva();
      const rechazada = (await f.listar()).find((x) => x.estado === "rejected")!;
      const enP = await f.enviarAPapelera(rechazada.id, rechazada.version);
      const rest = await f.restaurar(rechazada.id, enP.version);
      expect(rest.estado).toBe("rejected");
      expect(rest.enPapelera).toBeUndefined();

      const cola = (await f.listar()).find((x) => x.estado === "pending")!;
      const enP2 = await f.enviarAPapelera(cola.id, cola.version);
      const rest2 = await f.restaurar(cola.id, enP2.version);
      expect(rest2.estado).toBe("pending_approval");
      expect(rest2.aprobadaPor).toBeUndefined();
      await expect(f.restaurar(cola.id, rest2.version)).rejects.toMatchObject({ codigo: "estado" }); // ya no está en la papelera
    });

    it("eliminar definitivamente: solo desde la papelera; la publicación desaparece y se avisa", async () => {
      const f = nueva();
      const eventos: EventoBandeja[] = [];
      f.suscribir((e) => eventos.push(e));
      await expect(f.eliminarDefinitivamente("j-8f2a", 1)).rejects.toMatchObject({
        codigo: "estado",
      }); // no está en la papelera
      const p = await f.enviarAPapelera("j-8f2a", 1);
      await expect(f.eliminarDefinitivamente("j-8f2a", 1)).rejects.toMatchObject({
        codigo: "version",
      });
      await f.eliminarDefinitivamente("j-8f2a", p.version);
      expect((await f.listar()).some((x) => x.id === "j-8f2a")).toBe(false);
      await expect(f.obtener("j-8f2a")).rejects.toMatchObject({ codigo: "no_existe" });
      expect(eventos.at(-1)).toMatchObject({ tipo: "job.deleted" });
    });

    it("vaciar la papelera elimina todo lo que hay en ella (y solo eso) y dice cuántas eran", async () => {
      const f = nueva();
      const a = await f.enviarAPapelera("j-8f2a", 1);
      await f.enviarAPapelera("j-7c11", 1);
      expect(a.enPapelera).toBeDefined();
      expect(await f.vaciarPapelera()).toBe(2);
      const resto = await f.listar();
      expect(resto).toHaveLength(5);
      expect(resto.some((x) => x.enPapelera)).toBe(false);
      expect(await f.vaciarPapelera()).toBe(0);
    });
  });
});
