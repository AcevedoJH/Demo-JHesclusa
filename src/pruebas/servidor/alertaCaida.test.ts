// @vitest-environment node
// "Server down" alert by email: after 60 consecutive minutes, only once, and "it is back" on recovery.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { guardarAjustes } from "@/servidor/ajustes/servicio";
import { auditoria, servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import {
  avisarServidoresCaidos,
  MAX_CORREOS_POR_PASADA,
  MINUTOS_ANTES_DE_AVISAR,
  MINUTOS_ANTES_DE_AVISAR_TITULAR,
} from "@/servidor/mcp/alertaCaida";
import { comprobarServidor } from "@/servidor/mcp/salud";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import { CLAVE_PRUEBA, crearServidorPrueba, ORIGEN } from "./ayudasHttp";
import { TOKEN_ADMIN_PRUEBA } from "./mcpFalso";

const MIN = 60_000;
const AHORA = new Date("2026-12-13T12:00:00Z");
const hace = (min: number) => new Date(AHORA.getTime() - min * MIN);

class CorreoFalso implements EnviadorCorreo {
  enviados: MensajeCorreo[] = [];
  entrega = true;
  enviar(m: MensajeCorreo): Promise<{ entregado: boolean }> {
    if (this.entrega) this.enviados.push(m);
    return Promise.resolve({ entregado: this.entrega });
  }
}

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let correo: CorreoFalso;
let ana: string;
let idServidor: string;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  correo = new CorreoFalso();
  srv.correo = correo;
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  ana = (
    await abierta.api.signUpEmail({
      body: { email: "ana@ejemplo.com", password: CLAVE_PRUEBA, name: "Ana" },
    })
  ).user.id;
  ({ id: idServidor } = await registrarServidorCola(bd, srv.boveda, {
    propietario: ana,
    nombre: "Mi Instagram",
    slug: "ig",
    urlAdmin: "http://127.0.0.1:1",
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
  }));
});
afterEach(async () => {
  await cerrarBd();
});

/** Emails addressed to people (not the summary to the owner). */
const personas = () => correo.enviados.filter((m) => m.tipo === "service_down");
const poner = (c: Partial<typeof servidoresMcp.$inferInsert>) =>
  bd.update(servidoresMcp).set(c).where(eq(servidoresMcp.id, idServidor));
const fila = async () =>
  (await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor)))[0]!;

describe("seguimiento de la caída (comprobación de salud)", () => {
  it("la primera comprobación fallida anota cuándo empezó y las siguientes la conservan", async () => {
    await comprobarServidor(srv, await fila(), AHORA.getTime());
    const f1 = await fila();
    expect(f1.ultimoEstado).toBe("offline");
    expect(f1.caidoDesde?.getTime()).toBe(AHORA.getTime());
    await comprobarServidor(srv, f1, AHORA.getTime() + 5 * MIN);
    expect((await fila()).caidoDesde?.getTime()).toBe(AHORA.getTime());
  });
});

describe("correo de «servidor caído»", () => {
  it("no avisa antes de 60 minutos seguidos", async () => {
    await poner({ ultimoEstado: "offline", caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR - 1) });
    const r = await avisarServidoresCaidos(srv, AHORA);
    expect(r.caidas).toBe(0);
    expect(personas()).toHaveLength(0);
  });

  it("a los 60 minutos avisa a su dueño UNA vez y lo anota; no repite", async () => {
    await poner({ ultimoEstado: "offline", caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR) });
    const r = await avisarServidoresCaidos(srv, AHORA);
    expect(r.caidas).toBe(1);
    expect(personas()).toHaveLength(1);
    const m = personas()[0]!;
    expect(m.para).toBe("ana@ejemplo.com");
    expect(m.tipo).toBe("service_down");
    expect(m.texto).toContain("Mi Instagram");
    expect(m.texto).toContain("60 minutos");
    expect(m.texto).not.toContain("127.0.0.1");
    expect((await fila()).avisoCaidaEn).not.toBeNull();
    expect(
      (await bd.select().from(auditoria)).some((a) => a.accion === "servidor.aviso_caida"),
    ).toBe(true);
    await avisarServidoresCaidos(srv, new Date(AHORA.getTime() + 5 * MIN));
    expect(personas()).toHaveLength(1);
  });

  it("el correo es tranquilo, lista qué revisar y enlaza a la casilla de Preferencias (texto y HTML)", async () => {
    await poner({ ultimoEstado: "offline", caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR + 5) });
    await avisarServidoresCaidos(srv, AHORA);
    const m = personas()[0]!;
    expect(m.texto).toContain("no hace falta que hagas nada con urgencia");
    expect(m.texto).toContain("1. Si es un servidor tuyo");
    expect(m.texto).toContain("3. En el panel");
    expect(m.texto).toContain("lo tienes activado en Ajustes → Preferencias → Avisos");
    expect(m.texto).toContain("/settings/preferences#avisos");
    // The HTML carries the same note (the https link is checked by the template test; here the origin is a test one).
    expect(m.html).toContain("Recibes este aviso porque lo tienes activado");
    expect(m.texto).not.toMatch(/!|URGENTE|[A-ZÁÉÍÓÚ]{5,}/); // no shouting or exclamation marks
  });

  it("si el correo no se entrega, no se anota y se reintenta en la siguiente pasada", async () => {
    await poner({ ultimoEstado: "offline", caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR + 10) });
    correo.entrega = false;
    const r1 = await avisarServidoresCaidos(srv, AHORA);
    expect(r1).toMatchObject({ caidas: 0, sinEntregar: 1 });
    expect((await fila()).avisoCaidaEn).toBeNull();
    correo.entrega = true;
    expect((await avisarServidoresCaidos(srv, AHORA)).caidas).toBe(1);
  });

  it("no avisa de servidores desconectados ni de cuentas no activas", async () => {
    await poner({
      ultimoEstado: "offline",
      caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR + 10),
      conectado: false,
    });
    await avisarServidoresCaidos(srv, AHORA);
    expect(personas()).toHaveLength(0);
    await poner({ conectado: true });
    await bd.update(user).set({ estado: "suspended", suspendidoEn: AHORA }).where(eq(user.id, ana));
    await avisarServidoresCaidos(srv, AHORA);
    expect(personas()).toHaveLength(0);
  });

  it("un servidor de la plataforma avisa al titular a los 30 min (una vez, sin datos de la persona) y a la persona aún no", async () => {
    await poner({
      ultimoEstado: "offline",
      caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR_TITULAR + 5),
      origen: "platform",
    });
    await avisarServidoresCaidos(srv, AHORA);
    const aviso = correo.enviados.find((m) => m.tipo === "server_down");
    expect(aviso).toBeDefined();
    expect(aviso!.texto).not.toContain("ana@ejemplo.com");
    expect(aviso!.texto).not.toContain("Mi Instagram");
    expect(personas()).toHaveLength(0); // it is the person's turn at the due time
    expect((await fila()).avisoCaidaEn).toBeNull();
    expect((await fila()).avisoCaidaTitularEn).not.toBeNull();
    // It is not repeated on the next pass.
    await avisarServidoresCaidos(srv, new Date(AHORA.getTime() + 5 * MIN));
    expect(correo.enviados.filter((m) => m.tipo === "server_down")).toHaveLength(1);
  });

  it("si el aviso al titular no se entrega, no se anota y se reintenta", async () => {
    await poner({
      ultimoEstado: "offline",
      caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR_TITULAR + 5),
      origen: "platform",
    });
    correo.entrega = false;
    await avisarServidoresCaidos(srv, AHORA);
    expect((await fila()).avisoCaidaTitularEn).toBeNull();
    correo.entrega = true;
    await avisarServidoresCaidos(srv, AHORA);
    expect((await fila()).avisoCaidaTitularEn).not.toBeNull();
  });

  it("antes de 30 min no avisa al titular", async () => {
    await poner({
      ultimoEstado: "offline",
      caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR_TITULAR - 1),
      origen: "platform",
    });
    await avisarServidoresCaidos(srv, AHORA);
    expect(correo.enviados.find((m) => m.tipo === "server_down")).toBeUndefined();
  });

  it("un servidor de terceros NUNCA avisa al titular, ni a los 30 ni a la hora", async () => {
    await poner({
      ultimoEstado: "offline",
      caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR_TITULAR + 5),
      origen: "external",
    });
    await avisarServidoresCaidos(srv, AHORA);
    expect(correo.enviados.find((m) => m.tipo === "server_down")).toBeUndefined();
    expect(personas()).toHaveLength(0);
  });

  it("un servidor de terceros (externo) avisa a su dueño, pero NO al titular", async () => {
    await poner({
      ultimoEstado: "offline",
      caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR + 10),
      origen: "external",
    });
    await avisarServidoresCaidos(srv, AHORA);
    expect(personas()).toHaveLength(1);
    expect(correo.enviados.find((m) => m.tipo === "server_down")).toBeUndefined();
  });

  it(`manda como mucho ${MAX_CORREOS_POR_PASADA} correos de personas por pasada`, async () => {
    const [base] = await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor));
    for (let i = 0; i < MAX_CORREOS_POR_PASADA + 3; i++) {
      await bd.insert(servidoresMcp).values({
        ...base!,
        id: crypto.randomUUID(),
        slug: `ig${i}`,
        nombre: `S${i}`,
        ultimoEstado: "offline",
        caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR + 10),
        avisoCaidaEn: null,
      });
    }
    await poner({ ultimoEstado: "online", caidoDesde: null });
    const r = await avisarServidoresCaidos(srv, AHORA);
    expect(r.caidas).toBe(MAX_CORREOS_POR_PASADA);
  });
});

describe("correo de «ha vuelto»", () => {
  it("si se había avisado y vuelve, manda un solo correo y borra la marca", async () => {
    await poner({ ultimoEstado: "online", caidoDesde: null, avisoCaidaEn: hace(10) });
    const r = await avisarServidoresCaidos(srv, AHORA);
    expect(r.recuperados).toBe(1);
    expect(correo.enviados[0]!.asunto).toContain("ha vuelto");
    expect((await fila()).avisoCaidaEn).toBeNull();
    await avisarServidoresCaidos(srv, AHORA);
    expect(correo.enviados).toHaveLength(1);
  });

  it("si nunca se avisó, no manda nada al volver", async () => {
    await poner({ ultimoEstado: "online", caidoDesde: null, avisoCaidaEn: null });
    await avisarServidoresCaidos(srv, AHORA);
    expect(personas()).toHaveLength(0);
  });
});

describe("preferencia «correo si un servidor se cae» (Preferencias → Avisos)", () => {
  it("apagada: no se envía ni el aviso de caída ni el «ha vuelto», y no se reintenta cada pasada", async () => {
    await guardarAjustes(bd, ana, { preferences: { notices: { email_server_down: false } } });
    // Third-party: this way the only possible email would be the person's (the owner would be told separately by a platform one).
    await poner({
      ultimoEstado: "offline",
      caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR + 5),
      origen: "external",
    });
    const r = await avisarServidoresCaidos(srv, AHORA);
    expect(r.caidas).toBe(0);
    expect(correo.enviados).toHaveLength(0);
    // It was marked "already notified": the next pass does not look at it again.
    expect((await fila()).avisoCaidaEn).not.toBeNull();
    await avisarServidoresCaidos(srv, new Date(AHORA.getTime() + 5 * MIN));
    expect(correo.enviados).toHaveLength(0);
    // It comes back: there is no "it is back" either and the mark is cleared.
    await poner({ ultimoEstado: "online", caidoDesde: null });
    await avisarServidoresCaidos(srv, new Date(AHORA.getTime() + 10 * MIN));
    expect(correo.enviados).toHaveLength(0);
    expect((await fila()).avisoCaidaEn).toBeNull();
  });

  it("encendida (por defecto): sí avisa", async () => {
    await poner({ ultimoEstado: "offline", caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR + 5) });
    expect((await avisarServidoresCaidos(srv, AHORA)).caidas).toBe(1);
    expect(personas()).toHaveLength(1);
  });

  it("solo de ciertos servidores: si el caído no está entre los elegidos no se envía nada; si está, sí", async () => {
    await guardarAjustes(bd, ana, {
      preferences: { notices: { email_server_down_servers: ["otro-servidor"] } },
    });
    await poner({
      ultimoEstado: "offline",
      caidoDesde: hace(MINUTOS_ANTES_DE_AVISAR + 5),
      origen: "external",
    });
    expect((await avisarServidoresCaidos(srv, AHORA)).caidas).toBe(0);
    expect(correo.enviados).toHaveLength(0);
    // Now it does watch it: the outage was already marked as notified, so a new outage is simulated.
    await guardarAjustes(bd, ana, {
      preferences: { notices: { email_server_down_servers: [idServidor] } },
    });
    await poner({ avisoCaidaEn: null });
    expect((await avisarServidoresCaidos(srv, AHORA)).caidas).toBe(1);
    expect(personas()).toHaveLength(1);
  });
});

describe("preferencias: email_server_down_servers", () => {
  it("null = todos; una lista no vacía de textos; rechaza vacía, no-lista o con valores raros; quita repetidos", async () => {
    const ok = await guardarAjustes(bd, ana, {
      preferences: { notices: { email_server_down_servers: ["a", "b", "a"] } },
    });
    expect(ok.preferences.notices.email_server_down_servers).toEqual(["a", "b"]);
    const todos = await guardarAjustes(bd, ana, {
      preferences: { notices: { email_server_down_servers: null } },
    });
    expect(todos.preferences.notices.email_server_down_servers).toBeNull();
    for (const malo of [[], "a", [1], [""], Array.from({ length: 101 }, (_, i) => `s${i}`)]) {
      await expect(
        guardarAjustes(bd, ana, {
          preferences: { notices: { email_server_down_servers: malo as never } },
        }),
      ).rejects.toThrow();
    }
  });
});
