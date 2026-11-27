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
});
