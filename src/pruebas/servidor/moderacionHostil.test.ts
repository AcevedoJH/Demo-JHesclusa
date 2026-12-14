// @vitest-environment node
// BE-16 b6: pruebas HOSTILES de conjunto de la moderación manual. Cada caso intenta romper una garantía de las
// medidas del titular, de la sesión limitada o de las declaraciones, como lo haría alguien con mala intención.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import {
  auditoria,
  correosBloqueados,
  declaracionesCuenta,
  medidasCuenta,
  session,
  user,
} from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
  ponerAplicacion2fa,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let titular: ClientePrueba;
let ana: string;
const CORREO_ANA = "ana.secreta@ejemplo.com";
const NOTA = "NOTA-INTERNA-CONFIDENCIAL";
const EXPL = "Hemos comprobado contenido que incumple las Condiciones de uso.";
const TEXTO = "Mi versión: esa imagen era de mi propio negocio y puedo demostrarlo con facturas.";

async function crearPersona(correo: string, nombre: string): Promise<string> {
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  const alta = await abierta.api.signUpEmail({
    body: { email: correo, password: CLAVE_PRUEBA, name: nombre },
  });
  await bd.delete(session).where(eq(session.userId, alta.user.id));
  return alta.user.id;
}
async function entrarComo(correo: string): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: correo, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  return c;
}
type Accion = "suspend" | "reactivate" | "block" | "delete";
async function medida(accion: Accion, cuerpo: unknown, id = ana) {
  await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
  return titular.pedir(
    `POST /admin/users/:id/${accion}` as "POST /admin/users/:id/suspend",
    cuerpo,
    { params: { id } },
  );
}
const susp = (extra = {}) => ({ category: "third_data", explanation: EXPL, ...extra });
const bloq = (extra = {}) => ({ ...susp(), confirm_email: CORREO_ANA, ...extra });
const borr = () => ({
  category: "fraud",
  confirm_email: CORREO_ANA,
  evidence_considered: true,
  irreversible: true,
});

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  titular = await entrarComo(CORREO_TITULAR);
  await activarDosFactoresDelTitular(bd);
  ana = await crearPersona(CORREO_ANA, "Ana");
});
afterEach(() => cerrarBd());

describe("textos hostiles", () => {
  const NUL = "Texto válido con un byte nulo \u0000 escondido en medio.";
  const BIDI = "Texto válido con ‮ caracteres de dirección que invierten el texto.";

  it("la declaración con caracteres de control o de dirección: 422, nunca 500", async () => {
    await medida("suspend", susp());
    const c = await entrarComo(CORREO_ANA);
    for (const malo of [NUL, BIDI]) {
      const r = await c.pedir("POST /account/statement", { text: malo });
      expect(r.status).toBe(422);
    }
    expect(await bd.select().from(declaracionesCuenta)).toHaveLength(0);
    // Los saltos de línea y tabuladores normales SÍ valen (es un texto libre).
    expect(
      (await c.pedir("POST /account/statement", { text: `${TEXTO}\n\nGracias.\tUn saludo.` }))
        .status,
    ).toBe(201);
  });

  it("la explicación y la nota de una medida con caracteres de control: 422 y no se anota nada", async () => {
    for (const cuerpo of [
      susp({ explanation: NUL }),
      susp({ explanation: BIDI }),
      susp({ internal_note: NUL }),
    ]) {
      expect((await medida("suspend", cuerpo)).status).toBe(422);
    }
    expect(await bd.select().from(medidasCuenta)).toHaveLength(0);
    expect((await bd.select().from(user).where(eq(user.id, ana)))[0].estado).toBe("active");
  });

  it("HTML o scripts se guardan como TEXTO y salen como JSON (la interfaz no los interpreta)", async () => {
    await medida("suspend", susp());
    const c = await entrarComo(CORREO_ANA);
    const html = `<script>alert(1)</script> ${TEXTO}`;
    expect((await c.pedir("POST /account/statement", { text: html })).status).toBe(201);
    const r = await titular.pedir("GET /admin/users/:id", undefined, { params: { id: ana } });
    expect(r.cuerpo.statements[0].text).toBe(html);
  });
});

describe("protección de las peticiones", () => {
  it("sin token CSRF o con origen ajeno: 403 y NO pasa nada (medidas y declaración)", async () => {
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const sin = await titular.pedir("POST /admin/users/:id/suspend", susp(), {
      params: { id: ana },
      sinCsrf: true,
    });
    expect([sin.status, sin.cuerpo.code]).toEqual([403, "csrf_invalid"]);
    const ajeno = await titular.pedir("POST /admin/users/:id/suspend", susp(), {
      params: { id: ana },
      origen: "https://malo.example",
    });
    expect([ajeno.status, ajeno.cuerpo.code]).toEqual([403, "csrf_invalid"]);
    expect((await bd.select().from(user).where(eq(user.id, ana)))[0].estado).toBe("active");

    await medida("suspend", susp());
    const c = await entrarComo(CORREO_ANA);
    const d = await c.pedir("POST /account/statement", { text: TEXTO }, { sinCsrf: true });
    expect([d.status, d.cuerpo.code]).toEqual([403, "csrf_invalid"]);
    expect(await bd.select().from(declaracionesCuenta)).toHaveLength(0);
  });

  it("una persona normal (o un delegado) no puede ver ni tocar las declaraciones de otra", async () => {
    const bea = await crearPersona("bea@ejemplo.com", "Bea");
    const b = await entrarComo("bea@ejemplo.com");
    const r = await b.pedir("GET /admin/users/:id", undefined, { params: { id: ana } });
    expect(r.status).toBe(403);
    await bd.update(user).set({ rol: "admin", twoFactorEnabled: true }).where(eq(user.id, bea));
    await ponerAplicacion2fa(bd, bea);
    expect((await b.pedir("GET /admin/users/:id", undefined, { params: { id: ana } })).status).toBe(
      403,
    );
  });
});

describe("el historial de la persona y su declaración", () => {
  it("al suspenderla otra vez, el contador de declaraciones empieza de cero (es por medida)", async () => {
    await medida("suspend", susp());
    let c = await entrarComo(CORREO_ANA);
    for (let i = 0; i < 3; i++)
      expect((await c.pedir("POST /account/statement", { text: TEXTO })).status).toBe(201);
    expect((await c.pedir("POST /account/statement", { text: TEXTO })).status).toBe(409);
    expect((await medida("reactivate", { outcome: "clear", explanation: EXPL })).status).toBe(200);
    expect((await medida("suspend", susp({ explanation: `${EXPL} Segunda vez.` }))).status).toBe(
      200,
    );
    c = await entrarComo(CORREO_ANA);
    const st = (await c.pedir("GET /account/status")).cuerpo;
    expect(st.statements).toEqual([]); // las de la medida anterior no cuentan ni se muestran como nuevas
    expect(st.can_submit_statement).toBe(true);
    expect((await c.pedir("POST /account/statement", { text: TEXTO })).status).toBe(201);
    // El titular conserva TODAS (las de las dos medidas).
    const ficha = await titular.pedir("GET /admin/users/:id", undefined, { params: { id: ana } });
    expect(ficha.cuerpo.statements).toHaveLength(4);
  });
});

describe("recorrido completo suspender → declarar → bloquear → borrar", () => {
  it("no se escapa NADA personal a la auditoría, y la evidencia mínima sobrevive al borrado", async () => {
    expect((await medida("suspend", susp({ internal_note: NOTA }))).status).toBe(200);
    const c = await entrarComo(CORREO_ANA);
    expect((await c.pedir("POST /account/statement", { text: TEXTO })).status).toBe(201);
    expect((await medida("block", bloq({ internal_note: NOTA }))).status).toBe(200);
    expect((await medida("delete", borr())).status).toBe(200);

    // La cuenta ya no existe y su declaración se fue con ella (datos personales)…
    expect(await bd.select().from(user).where(eq(user.id, ana))).toHaveLength(0);
    expect(await bd.select().from(declaracionesCuenta)).toHaveLength(0);
    // …no puede volver a entrar…
    const otra = new ClientePrueba(srv);
    expect(
      (await otra.pedir("POST /auth/login", { email: CORREO_ANA, password: CLAVE_PRUEBA })).status,
    ).toBe(401);
    // …y queda la evidencia mínima: historial (con motivo) y la huella del correo.
    const historial = await bd.select().from(medidasCuenta);
    expect(historial.map((m) => m.tipo).sort()).toEqual(["block", "delete", "suspend"]);
    expect(await bd.select().from(correosBloqueados)).toHaveLength(1);

    // La auditoría tiene metadatos, nunca el correo, la nota interna ni lo que escribió la persona.
    const volcado = JSON.stringify(await bd.select().from(auditoria)).toLowerCase();
    for (const secreto of ["ana.secreta", NOTA.toLowerCase(), "facturas", "negocio"]) {
      expect(volcado, secreto).not.toContain(secreto);
    }
    // El historial de medidas tampoco guarda el correo (solo su huella).
    expect(JSON.stringify(historial).toLowerCase()).not.toContain("ana.secreta");
  });

  it("el correo de quien fue expulsado no se puede reutilizar disfrazándolo con un alias", async () => {
    await medida("suspend", susp());
    await medida("block", bloq());
    await medida("delete", borr());
    const { huellaCorreo } = await import("@/servidor/moderacion/huellaCorreo");
    const guardada = (await bd.select().from(correosBloqueados))[0].huella;
    for (const alias of ["Ana.Secreta@ejemplo.com", "ana.secreta+otra@ejemplo.com"])
      expect(huellaCorreo(srv.claveSello, alias), alias).toBe(guardada);
  });
});
