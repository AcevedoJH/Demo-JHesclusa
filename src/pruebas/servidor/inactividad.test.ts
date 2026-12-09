// @vitest-environment node
// Inactividad de 12 meses (doc 20 §3.8b): aviso a los 11 meses SOLO si se entrega, baja a los 12 con 14 días de gracia.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { cancelarBajaPendiente } from "@/servidor/cuentas/cancelarBaja";
import {
  contarSinAviso,
  DIAS_ENTRE_AVISO_Y_BAJA,
  MAX_AVISOS_POR_PASADA,
  revisarInactividad,
} from "@/servidor/cuentas/inactividad";
import { auditoria, medidasCuenta, session, tokensGateway, user } from "@/servidor/bd/esquema";
import { obtenerPerfil } from "@/servidor/auth/perfil";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { huellaCorreo } from "@/servidor/moderacion/huellaCorreo";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import { CLAVE_PRUEBA, crearServidorPrueba, ORIGEN } from "./ayudasHttp";

const DIA = 86_400_000;
const AHORA = new Date("2026-12-09T10:00:00Z");
const hace = (dias: number) => new Date(AHORA.getTime() - dias * DIA);

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let ana: string;
const CORREO = "ana@ejemplo.com";

/** Enviador de mentira: apunta lo que se manda y entrega o no según se le diga. */
class CorreoFalso implements EnviadorCorreo {
  enviados: MensajeCorreo[] = [];
  entrega = true;
  enviar(m: MensajeCorreo): Promise<{ entregado: boolean }> {
    if (this.entrega) this.enviados.push(m);
    return Promise.resolve({ entregado: this.entrega });
  }
}
let correo: CorreoFalso;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  correo = new CorreoFalso();
  srv.correo = correo;
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  ana = (
    await abierta.api.signUpEmail({ body: { email: CORREO, password: CLAVE_PRUEBA, name: "Ana" } })
  ).user.id;
  // Sin sesiones: lo que cuenta aquí es `ultimo_acceso_en`.
  await bd.delete(session).where(eq(session.userId, ana));
});
afterEach(async () => {
  await cerrarBd();
});

const inactivaDesde = (dias: number, id = ana) =>
  bd
    .update(user)
    .set({ createdAt: hace(dias + 1), ultimoAccesoEn: hace(dias) })
    .where(eq(user.id, id));
const fila = async (id = ana) => (await bd.select().from(user).where(eq(user.id, id)))[0]!;

describe("aviso a los 11 meses", () => {
  it("no avisa a quien tiene menos de 335 días sin actividad", async () => {
    await inactivaDesde(334);
    const r = await revisarInactividad(srv, AHORA);
    expect(r).toMatchObject({ avisadas: 0 });
    expect(correo.enviados).toHaveLength(0);
  });

  it("a los 335 días manda el correo (tipo inactivity, bilingüe, con la fecha límite y sin enlaces con token) y anota la fecha", async () => {
    await inactivaDesde(335);
    const r = await revisarInactividad(srv, AHORA);
    expect(r).toMatchObject({ avisadas: 1, sinEntregar: 0 });
    expect(correo.enviados).toHaveLength(1);
    const m = correo.enviados[0]!;
    expect(m.tipo).toBe("inactivity");
    expect(m.para).toBe(CORREO);
    // Inactiva desde hace 335 días: cumple 365 dentro de 30 días → límite = hoy + 30 días.
    expect(m.texto).toContain("2027-01-08");
    expect(m.texto).toContain("14 días");
    expect(m.texto).toContain("14 more days");
    expect(m.texto).toContain(ORIGEN);
    expect((await fila()).avisoInactividadEn?.toISOString()).toBe(AHORA.toISOString());
    const apuntes = (await bd.select().from(auditoria)).filter(
      (a) => a.accion === "cuenta.aviso_inactividad",
    );
    expect(apuntes).toHaveLength(1);
    expect(JSON.stringify(apuntes)).not.toContain(CORREO);
  });

  it("si la cuenta lleva MÁS de 11 meses, la fecha límite respeta igualmente los 30 días de antelación", async () => {
    await inactivaDesde(364);
    await revisarInactividad(srv, AHORA);
    expect(correo.enviados[0]!.texto).toContain("2027-01-08"); // hoy + 30, no «mañana»
  });

  it("NO se anota el aviso si el correo no se entregó: la cuenta se reintenta mañana y se cuenta para el titular", async () => {
    await inactivaDesde(340);
    correo.entrega = false;
    const r = await revisarInactividad(srv, AHORA);
    expect(r).toMatchObject({ avisadas: 0, sinEntregar: 1 });
    expect((await fila()).avisoInactividadEn).toBeNull();
    expect(await contarSinAviso(bd, AHORA)).toBe(1);
    correo.entrega = true;
    expect(await revisarInactividad(srv, AHORA)).toMatchObject({ avisadas: 1 });
    expect(await contarSinAviso(bd, AHORA)).toBe(0);
  });

  it("un fallo al enviar (excepción) cuenta como no entregado y no rompe la pasada", async () => {
    await inactivaDesde(340);
    srv.correo = {
      enviar: () => Promise.reject(new Error("fallo")),
    };
    expect(await revisarInactividad(srv, AHORA)).toMatchObject({ avisadas: 0, sinEntregar: 1 });
  });

  it("no avisa dos veces", async () => {
    await inactivaDesde(340);
    await revisarInactividad(srv, AHORA);
    await revisarInactividad(srv, new Date(AHORA.getTime() + DIA));
    expect(correo.enviados).toHaveLength(1);
  });

  it("limita los avisos por pasada para no gastar la cuota diaria de correos", async () => {
    const abierta = crearAuth({
      bd,
      secreto: SECRETO_PRUEBA,
      urlBase: ORIGEN,
      permitirAltas: true,
    });
    for (let i = 0; i < MAX_AVISOS_POR_PASADA + 5; i++) {
      const id = (
        await abierta.api.signUpEmail({
          body: { email: `p${i}@ejemplo.com`, password: CLAVE_PRUEBA, name: `P${i}` },
        })
      ).user.id;
      await inactivaDesde(340, id);
    }
    await bd.delete(session);
    const r = await revisarInactividad(srv, AHORA);
    expect(r.avisadas).toBe(MAX_AVISOS_POR_PASADA);
    expect(await contarSinAviso(bd, AHORA)).toBe(5);
  });
});

describe("baja a los 12 meses", () => {
  const avisadaHace = (dias: number) =>
    bd
      .update(user)
      .set({ avisoInactividadEn: hace(dias) })
      .where(eq(user.id, ana));

  it("programa la baja con 14 días de gracia cuando pasaron ≥ 30 días del aviso Y ≥ 365 sin actividad", async () => {
    await inactivaDesde(366);
    await avisadaHace(DIAS_ENTRE_AVISO_Y_BAJA);
    const r = await revisarInactividad(srv, AHORA);
    expect(r.bajasProgramadas).toBe(1);
    expect((await fila()).bajaProgramadaEn?.toISOString()).toBe(
      new Date(AHORA.getTime() + 14 * DIA).toISOString(),
    );
    expect(
      (await bd.select().from(auditoria)).filter((a) => a.accion === "cuenta.baja_inactividad"),
    ).toHaveLength(1);
  });

  it("NO programa la baja si el aviso es de hace menos de 30 días, aunque ya pasen 12 meses", async () => {
    await inactivaDesde(400);
    await avisadaHace(DIAS_ENTRE_AVISO_Y_BAJA - 1);
    expect((await revisarInactividad(srv, AHORA)).bajasProgramadas).toBe(0);
    expect((await fila()).bajaProgramadaEn).toBeNull();
  });

  it("NO programa la baja si aún no se cumplen 365 días sin actividad", async () => {
    await inactivaDesde(364);
    await avisadaHace(60);
    expect((await revisarInactividad(srv, AHORA)).bajasProgramadas).toBe(0);
  });

  it("NUNCA programa una baja sin aviso entregado", async () => {
    await inactivaDesde(800);
    correo.entrega = false;
    const r = await revisarInactividad(srv, AHORA);
    expect(r.bajasProgramadas).toBe(0);
    expect((await fila()).bajaProgramadaEn).toBeNull();
  });

  it("de aviso a baja de principio a fin: día 0 aviso, día 30 baja, y la purga normal hace el resto", async () => {
    await inactivaDesde(335);
    await revisarInactividad(srv, AHORA);
    const dia30 = new Date(AHORA.getTime() + 30 * DIA);
    const r = await revisarInactividad(srv, dia30);
    expect(r.bajasProgramadas).toBe(1);
    expect((await fila()).bajaProgramadaEn!.getTime()).toBe(dia30.getTime() + 14 * DIA);
  });
});

describe("volver cancela todo", () => {
  it("quien entra después del aviso (sesión o token de gateway) pierde el aviso y no se le da de baja", async () => {
    await inactivaDesde(340);
    await revisarInactividad(srv, AHORA);
    expect((await fila()).avisoInactividadEn).not.toBeNull();
    // Entra: la sesión más reciente es posterior al aviso.
    await bd.insert(session).values({
      id: "s1",
      token: "t1",
      userId: ana,
      expiresAt: new Date(AHORA.getTime() + 7 * DIA),
      updatedAt: new Date(AHORA.getTime() + 5 * DIA),
    });
    const r = await revisarInactividad(srv, new Date(AHORA.getTime() + 40 * DIA));
    expect(r).toMatchObject({ avisosRetirados: 1, bajasProgramadas: 0 });
    const f = await fila();
    expect(f.avisoInactividadEn).toBeNull();
    expect(f.bajaProgramadaEn).toBeNull();
  });

  it("el uso de un token de gateway también cuenta como actividad", async () => {
    await inactivaDesde(400);
    await bd.insert(tokensGateway).values({
      propietario: ana,
      nombre: "t",
      huella: "h".repeat(64),
      todos: true,
      ultimoUso: hace(2),
    });
    expect(await revisarInactividad(srv, AHORA)).toMatchObject({ avisadas: 0 });
    expect(correo.enviados).toHaveLength(0);
    expect((await fila()).ultimoAccesoEn!.getTime()).toBe(hace(2).getTime());
  });

  it("al reactivar una baja por inactividad se borra el aviso y no vuelve a programarse sola", async () => {
    await inactivaDesde(366);
    await bd
      .update(user)
      .set({ avisoInactividadEn: hace(31), bajaProgramadaEn: new Date(AHORA.getTime() + 5 * DIA) })
      .where(eq(user.id, ana));
    // Entra (el inicio de sesión anota el acceso) y pulsa «Reactivar».
    await bd.update(user).set({ ultimoAccesoEn: AHORA }).where(eq(user.id, ana));
    expect(await cancelarBajaPendiente(srv, ana, "127.0.0.1")).toBe(true);
    const f = await fila();
    expect(f.bajaProgramadaEn).toBeNull();
    expect(f.avisoInactividadEn).toBeNull();
    expect(await revisarInactividad(srv, new Date(AHORA.getTime() + DIA))).toMatchObject({
      avisadas: 0,
      bajasProgramadas: 0,
    });
  });

  it("mientras hay una baja en marcha no se borra el aviso aunque la persona entre (la baja sigue hasta que reactive)", async () => {
    await inactivaDesde(366);
    await bd
      .update(user)
      .set({ avisoInactividadEn: hace(31), bajaProgramadaEn: new Date(AHORA.getTime() + 5 * DIA) })
      .where(eq(user.id, ana));
    await bd.update(user).set({ ultimoAccesoEn: AHORA }).where(eq(user.id, ana));
    await revisarInactividad(srv, AHORA);
    const f = await fila();
    expect(f.avisoInactividadEn).not.toBeNull();
    expect(f.bajaProgramadaEn).not.toBeNull();
  });
});

describe("quién queda fuera", () => {
  it("el titular, las cuentas penalizadas y las no activas no reciben aviso ni baja", async () => {
    // Titular.
    const [titular] = await bd.select().from(user).where(eq(user.rol, "owner"));
    await inactivaDesde(900, titular!.id);
    await revisarInactividad(srv, AHORA);
    expect(correo.enviados).toHaveLength(0);
    expect(await contarSinAviso(bd, AHORA)).toBe(0);
    await inactivaDesde(900);
    // Con avisos de moderación.
    await bd.update(user).set({ avisosN: 1 }).where(eq(user.id, ana));
    await revisarInactividad(srv, AHORA);
    expect(correo.enviados).toHaveLength(0);
    // Con una suspensión pasada en el historial.
    await bd.update(user).set({ avisosN: 0 }).where(eq(user.id, ana));
    await bd.insert(medidasCuenta).values({
      cuenta: ana,
      huellaCorreo: huellaCorreo(srv.claveSello, CORREO),
      tipo: "suspend",
      estadoAnterior: "active",
      estadoNuevo: "suspended",
      actor: "titular",
    });
    await revisarInactividad(srv, AHORA);
    expect(correo.enviados).toHaveLength(0);
    // Suspendida ahora.
    await bd.update(user).set({ estado: "suspended", suspendidoEn: AHORA }).where(eq(user.id, ana));
    await revisarInactividad(srv, AHORA);
    expect(correo.enviados).toHaveLength(0);
    expect(await contarSinAviso(bd, AHORA)).toBe(0);
  });

  it("una reactivación sin penalización previa NO la excluye", async () => {
    await inactivaDesde(340);
    await bd.insert(medidasCuenta).values({
      cuenta: ana,
      huellaCorreo: huellaCorreo(srv.claveSello, CORREO),
      tipo: "reactivate",
      estadoAnterior: "active",
      estadoNuevo: "active",
      actor: "titular",
    });
    expect(await revisarInactividad(srv, AHORA)).toMatchObject({ avisadas: 1 });
  });

  it("quien ya tiene una baja programada (la pidió él) no recibe aviso de inactividad", async () => {
    await inactivaDesde(340);
    await bd
      .update(user)
      .set({ bajaProgramadaEn: new Date(AHORA.getTime() + DIA) })
      .where(eq(user.id, ana));
    await revisarInactividad(srv, AHORA);
    expect(correo.enviados).toHaveLength(0);
  });
});

describe("motivo de la baja en el perfil", () => {
  const motivo = async () => (await obtenerPerfil(bd, ana, "x"))?.deletion_reason;

  it("sin baja: null; baja del sistema por inactividad: «inactivity»; baja pedida por la persona: «user»", async () => {
    expect(await motivo()).toBeNull();
    await bd
      .update(user)
      .set({ bajaProgramadaEn: new Date(AHORA.getTime() + 5 * DIA), avisoInactividadEn: hace(40) })
      .where(eq(user.id, ana));
    expect(await motivo()).toBe("inactivity");
    await bd.update(user).set({ avisoInactividadEn: null }).where(eq(user.id, ana));
    expect(await motivo()).toBe("user");
  });
});
