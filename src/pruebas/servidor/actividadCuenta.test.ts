// @vitest-environment node
// Actividad de mi cuenta (punto 10): `GET /me/security-activity` (lista cerrada, sin IP ni intentos fallidos) y la
// preferencia `security.new_device_alert` (desactiva solo el correo de «dispositivo nuevo»).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, user } from "@/servidor/bd/esquema";
import { anotar } from "@/servidor/auditoria";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { ClientePrueba, CLAVE_PRUEBA, CORREO_TITULAR, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrar: () => Promise<void>;
const buzon: MensajeCorreo[] = [];
class Captura implements EnviadorCorreo {
  async enviar(m: MensajeCorreo) {
    buzon.push(m);
    return { entregado: true };
  }
}
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";

beforeEach(async () => {
  ({ srv, bd, cerrar } = await crearServidorPrueba());
  srv.correo = new Captura();
  buzon.length = 0;
});
afterEach(() => cerrar());

const entrar = async (c: ClientePrueba, userAgent = FIREFOX) =>
  c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA }, { userAgent });
const nuevos = () => buzon.filter((m) => m.tipo === "new_device");

describe("preferences.security.new_device_alert", () => {
  it("por defecto activo; se puede apagar y encender, y rechaza lo que no es booleano", async () => {
    const c = new ClientePrueba(srv);
    await entrar(c);
    expect((await c.pedir("GET /me/settings")).cuerpo.preferences.security).toEqual({
      idle_timeout_minutes: null,
      new_device_alert: true,
      password_change_sessions: "all",
    });
    const a = await c.pedir("PUT /me/settings", {
      preferences: { security: { new_device_alert: false } },
    });
    expect(a.cuerpo.preferences.security.new_device_alert).toBe(false);
    // Tocar el cierre por inactividad no pisa el aviso.
    const b = await c.pedir("PUT /me/settings", {
      preferences: { security: { idle_timeout_minutes: 60 } },
    });
    expect(b.cuerpo.preferences.security).toEqual({
      idle_timeout_minutes: 60,
      new_device_alert: false,
      password_change_sessions: "all",
    });
    const malo = await c.pedir("PUT /me/settings", {
      preferences: { security: { new_device_alert: "no" } },
    });
    expect(malo.status).toBeGreaterThanOrEqual(400);
  });

  it("apagado: un dispositivo nuevo no manda correo, pero la entrada queda anotada", async () => {
    const c1 = new ClientePrueba(srv);
    await entrar(c1);
    await c1.pedir("PUT /me/settings", { preferences: { security: { new_device_alert: false } } });
    await entrar(new ClientePrueba(srv), CHROME);
    expect(nuevos()).toHaveLength(0);
    const filas = await bd.select().from(auditoria);
    const f = filas.find((x) => x.accion === "acceso.dispositivo_nuevo");
    expect(f?.detalles).toMatchObject({ entregado: false, avisar: false });
  });

  it("encendido (por defecto): sí manda el correo", async () => {
    await entrar(new ClientePrueba(srv));
    await entrar(new ClientePrueba(srv), CHROME);
    expect(nuevos()).toHaveLength(1);
  });
});

describe("GET /me/security-activity", () => {
  it("lleva solo lo permitido: entradas y dispositivos nuevos, sin IP, sin intentos fallidos ni lo del titular", async () => {
    const c = new ClientePrueba(srv);
    await entrar(c);
    await entrar(new ClientePrueba(srv), CHROME);
    const [t] = await bd.select({ id: user.id }).from(user);
    const id = t!.id;
    await anotar(bd, {
      actor: "desconocido",
      propietario: id,
      accion: "acceso.login_fallido",
      ip: "203.0.113.5",
    });
    await anotar(bd, { actor: "otra-persona", propietario: id, accion: "titular.ver_registro" });
    await anotar(bd, { actor: id, propietario: id, accion: "cuenta.cambiar_correo" });
    const r = await c.pedir("GET /me/security-activity");
    expect(r.status).toBe(200);
    const acciones = r.cuerpo.entries.map((e: { action: string }) => e.action);
    expect(acciones).toContain("acceso.login");
    expect(acciones).toContain("acceso.dispositivo_nuevo");
    expect(acciones).toContain("cuenta.cambiar_correo");
    expect(acciones).not.toContain("acceso.login_fallido");
    expect(acciones).not.toContain("titular.ver_registro");
    for (const e of r.cuerpo.entries) expect(Object.keys(e).sort()).toEqual(["action", "at", "id"]);
    expect(JSON.stringify(r.cuerpo)).not.toContain("203.0.113.5");
  });

  it("solo ve lo suyo y exige sesión", async () => {
    expect((await new ClientePrueba(srv).pedir("GET /me/security-activity")).status).toBe(401);
  });
});
