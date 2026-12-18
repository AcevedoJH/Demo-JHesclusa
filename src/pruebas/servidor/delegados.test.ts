// @vitest-environment node
// DELEGATED administrators. Person × permission matrix over the `/admin/*` routes:
// without permission, expired and revoked get 403; with permission only their own is open; nobody promotes themself.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { concederPermisos, revocarPermisos, type PermisoAdmin } from "@/servidor/admin/permisos";
import { correosBloqueados, user } from "@/servidor/bd/esquema";
import { huellaCorreo } from "@/servidor/moderacion/huellaCorreo";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { RUTAS, type ClaveRuta } from "@/servidor/http/rutas";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ponerAplicacion2fa,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let titular: ClientePrueba;
let anonimo: ClientePrueba;
let delegada: ClientePrueba;
let idTitular: string;
let idDelegada: string;
const CORREO = "delegada@ejemplo.com";
const CLAVE = "una-clave-larga-y-segura";
const UUID = "00000000-0000-4000-8000-000000000000";
const buzon: MensajeCorreo[] = [];
class EnviadorCaptura implements EnviadorCorreo {
  async enviar(m: MensajeCorreo) {
    buzon.push(m);
    return { entregado: true };
  }
}

const invitar = (c: ClientePrueba, email: string, role: "user" | "admin" = "user") =>
  c.pedir("POST /admin/invitations", {
    email,
    note: "",
    days: 7,
    role,
    permissions: role === "admin" ? ["moderation_manage"] : [],
    role_expires_at: null,
  });

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  buzon.length = 0;
  srv.correo = new EnviadorCaptura();
  idTitular = (await bd.select().from(user))[0]!.id;
  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  anonimo = new ClientePrueba(srv);

  const inv = await invitar(titular, CORREO);
  const mail = buzon.find((x) => x.para === CORREO && x.tipo === "invitation")!;
  const enlace = /https?:\/\/\S+/.exec(mail.texto)![0];
  expect(
    (
      await anonimo.pedir("POST /auth/register", {
        invitation_token: new URL(enlace).searchParams.get("i"),
        invitation_code: inv.cuerpo.code,
        email: CORREO,
        password: CLAVE,
        birth_date: "1990-01-01",
        age_declaration: true,
        terms_accepted: true,
        full_name: "Persona de Prueba",
        identity_declaration: true,
      })
    ).status,
  ).toBe(201);
  delegada = new ClientePrueba(srv);
  await delegada.pedir("POST /auth/login", { email: CORREO, password: CLAVE });
  idDelegada = (await bd.select().from(user).where(eq(user.email, CORREO)))[0]!.id;
  await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, idDelegada));
  await ponerAplicacion2fa(bd, idDelegada);
});
afterEach(() => cerrarBd());

const dar = (permisos: PermisoAdmin[], caducaEn: Date | null = null) =>
  concederPermisos(bd, { userId: idDelegada, permisos, por: idTitular, caducaEn });

const LISTA_INVITACIONES: ClaveRuta = "GET /admin/invitations";
const LISTA_DENUNCIAS: ClaveRuta = "GET /admin/abuse-reports";
const DE_INVITACIONES = (k: string) => k.includes("/admin/invitations");
const DE_MODERACION = (k: string) => k.includes("/admin/abuse-reports");
const rutasAdmin = (Object.keys(RUTAS) as ClaveRuta[]).filter((k) =>
  k.split(" ")[1]!.startsWith("/admin/"),
);

function parametros(clave: string): Record<string, string> {
  const p: Record<string, string> = {};
  for (const m of clave.matchAll(/:(\w+)/g)) p[m[1]!] = UUID;
  return p;
}
const cuerpoPara = (k: string) =>
  k.startsWith("GET ") || k.startsWith("DELETE ") ? undefined : {};
const estado = async (c: ClientePrueba, clave: ClaveRuta) =>
  (await c.pedir(clave, cuerpoPara(clave), { params: parametros(clave), version: 1 })).status;

describe("delegados: quién entra a qué", () => {
  it("sin ninguna concesión: 403 en toda ruta /admin/", async () => {
    for (const k of rutasAdmin) expect([k, await estado(delegada, k)]).toEqual([k, 403]);
  });

  it("con `invitations`: entra a invitaciones y a nada más", async () => {
    await dar(["invitations_manage"]);
    expect(await estado(delegada, LISTA_INVITACIONES)).toBe(200);
    const fallos: string[] = [];
    for (const k of rutasAdmin) {
      if (DE_INVITACIONES(k)) continue;
      if ((await estado(delegada, k)) !== 403) fallos.push(k);
    }
    expect(fallos).toEqual([]);
  });

  it("con `moderation`: entra a denuncias y a nada más", async () => {
    await dar(["moderation_manage"]);
    expect(await estado(delegada, LISTA_DENUNCIAS)).toBe(200);
    const fallos: string[] = [];
    for (const k of rutasAdmin) {
      if (DE_MODERACION(k)) continue;
      if ((await estado(delegada, k)) !== 403) fallos.push(k);
    }
    expect(fallos).toEqual([]);
  });

  it("con los dos permisos tampoco entra a Usuarios, medidas, externos ni retención (solo titular)", async () => {
    await dar(["moderation_manage", "invitations_manage"]);
    const fallos: string[] = [];
    for (const k of rutasAdmin) {
      if (DE_MODERACION(k) || DE_INVITACIONES(k)) continue;
      if ((await estado(delegada, k)) !== 403) fallos.push(k);
    }
    expect(fallos).toEqual([]);
  });

  it("el permiso no vale sin 2FA", async () => {
    await dar(["invitations_manage"]);
    await bd.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, idDelegada));
    expect(await estado(delegada, LISTA_INVITACIONES)).toBe(403);
  });

  it("caducado: 403 sin esperar a nada (se evalúa en cada petición)", async () => {
    await dar(["invitations_manage"], new Date(Date.now() + 60_000));
    expect(await estado(delegada, LISTA_INVITACIONES)).toBe(200);
    await revocarPermisos(bd, idDelegada, idTitular);
    await concederPermisos(bd, {
      userId: idDelegada,
      permisos: ["invitations_manage"],
      por: idTitular,
      caducaEn: new Date(Date.now() - 1000),
    });
    expect(await estado(delegada, LISTA_INVITACIONES)).toBe(403);
  });

  it("revocado: con la MISMA sesión abierta, el siguiente clic ya da 403", async () => {
    await dar(["invitations_manage"]);
    expect(await estado(delegada, LISTA_INVITACIONES)).toBe(200);
    await revocarPermisos(bd, idDelegada, idTitular);
    expect(await estado(delegada, LISTA_INVITACIONES)).toBe(403);
  });
});

describe("nadie se asciende solo", () => {
  it("un delegado de invitaciones puede invitar a un usuario normal, pero NO a un administrador", async () => {
    await dar(["invitations_manage"]);
    expect((await invitar(delegada, "otra@ejemplo.com", "user")).status).toBe(201);
    expect((await invitar(delegada, "admin2@ejemplo.com", "admin")).status).toBe(403);
  });

  it("el titular sigue pudiendo invitar a administradores", async () => {
    expect((await invitar(titular, "admin3@ejemplo.com", "admin")).status).toBe(201);
  });
});

describe("BE-16 bis · levantar el bloqueo de un correo NO es delegable", () => {
  it("un delegado con TODOS los permisos: ni ve la categoría del bloqueo ni puede levantarlo (403, sin cambios)", async () => {
    await dar(["moderation_manage", "invitations_manage"]);
    await bd
      .insert(correosBloqueados)
      .values({ huella: huellaCorreo(srv.claveSello, "malo@gmail.com"), categoria: "fraud" });
    const inv = await invitar(delegada, "malo@gmail.com");
    expect(inv.status).toBe(409);
    expect(inv.cuerpo.code).toBe("email_blocked");
    expect(inv.cuerpo.blocked_category).toBeUndefined();
    expect(inv.cuerpo.blocked_since).toBeUndefined();
    // Even if they confirm their password and send a correct body.
    expect((await delegada.pedir("POST /auth/reauth", { password: CLAVE })).status).toBe(204);
    const r = await delegada.pedir("POST /admin/blocked-emails/unblock", {
      email: "malo@gmail.com",
      reason: "Quiero levantar este bloqueo",
    });
    expect(r.status).toBe(403);
    expect(await bd.select().from(correosBloqueados)).toHaveLength(1);
  });
});
