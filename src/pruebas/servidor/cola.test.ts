// @vitest-environment node
// Bandeja de aprobación (hito 1, paso 3): el panel como intermediario seguro entre el navegador y el MCP.
// Se prueba contra un MCP FALSO que cumple el contrato real (HTTP de verdad: cabeceras, errores, SSE).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EsquemaEventoPost,
  EsquemaPost,
  aPublicacion,
  EsquemaServidor,
  EsquemaEstadisticas,
} from "@/datos/http/esquemas";
import { auditoria, servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { AnalizadorSse } from "@/servidor/mcp/sse";
import { McpFalso, TOKEN_ADMIN_PRUEBA } from "./mcpFalso";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let mcp: McpFalso;
let idServidor: string;
let idTitular: string;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  mcp = new McpFalso();
  await mcp.iniciar();
  idTitular = (await bd.select().from(user))[0].id;
  ({ id: idServidor } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram RecuperaFit",
    slug: "instagram",
    urlAdmin: mcp.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
    tokenExternoEmitidoEn: new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10),
  }));
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

/**
 * Entra como el titular. Para esta prueba basta con que la base de datos diga que tiene el 2FA activado
 * (lo que exige la bandeja): se marca DESPUÉS de abrir sesión, porque con el 2FA activo el acceso pediría
 * el código (eso ya se prueba en http.test.ts).
 */
async function entrar(con2fa = true): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  if (con2fa) await activarDosFactoresDelTitular(bd);
  return c;
}
const ruta = (extra: Record<string, string> = {}) => ({ params: { sid: idServidor, ...extra } });

describe("acceso y propiedad", () => {
  it("sin sesión: 401; el titular SIN 2FA no puede usar la bandeja (403 two_factor_missing)", async () => {
    expect(
      (await new ClientePrueba(srv).pedir("GET /servers/:sid/posts", undefined, ruta())).status,
    ).toBe(401);
    const r = await (await entrar(false)).pedir("GET /servers/:sid/posts", undefined, ruta());
    expect([r.status, r.cuerpo.code]).toEqual([403, "two_factor_missing"]);
  });

  it("cada persona solo ve y toca SUS servidores: el de otra persona da 404, igual que si no existiera", async () => {
    // Una segunda persona con su propio servidor.
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    const { id: ajeno } = await registrarServidorCola(bd, srv.boveda, {
      propietario: "otra",
      nombre: "Servidor ajeno",
      slug: "ajeno",
      urlAdmin: mcp.url,
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    });
    const job = mcp.anadir();
    const c = await entrar();
    for (const [clave, extra] of [
      ["GET /servers/:sid/posts", {}],
      ["GET /servers/:sid/posts/:id", { id: job.id }],
      ["POST /servers/:sid/trash/empty", {}],
    ] as const) {
      const r = await c.pedir(clave, clave.startsWith("POST") ? {} : undefined, {
        params: { sid: ajeno, ...extra },
      });
      expect([r.status, r.cuerpo.code], clave).toEqual([404, "not_found"]);
    }
    // Un id que no es un id de servidor tampoco explica nada.
    expect(
      (await c.pedir("GET /servers/:sid/posts", undefined, { params: { sid: "x' OR 1=1" } }))
        .status,
    ).toBe(404);
    // Y la lista de servidores solo trae los suyos.
    const lista = await c.pedir("GET /servers");
    expect(lista.cuerpo.items.map((s: { slug: string }) => s.slug)).toEqual(["instagram"]);
  });

  it("el ADMIN_TOKEN se guarda CIFRADO y nunca llega al navegador", async () => {
    const [fila] = await bd.select().from(servidoresMcp);
    expect(fila.tokenAdminCifrado).not.toContain(TOKEN_ADMIN_PRUEBA);
    expect((fila.tokenAdminCifrado ?? "").startsWith("v1.")).toBe(true);
    mcp.anadir();
    const c = await entrar();
    const textos = [
      JSON.stringify((await c.pedir("GET /servers")).cuerpo),
      JSON.stringify((await c.pedir("GET /servers/:sid/posts", undefined, ruta())).cuerpo),
    ];
    for (const t of textos) {
      expect(t).not.toContain(TOKEN_ADMIN_PRUEBA);
      expect(t).not.toContain(mcp.url);
    }
    // El MCP sí recibió el token correcto.
    expect(mcp.peticiones.at(-1)!.autorizacion).toBe(`Bearer ${TOKEN_ADMIN_PRUEBA}`);
  });

  it("el valor cifrado de un servidor NO sirve en otro (está atado a su fila)", async () => {
    const [fila] = await bd.select().from(servidoresMcp);
    expect(() =>
      srv.boveda.descifrar(fila.tokenAdminCifrado ?? "", "servidor:otro-id:token_admin"),
    ).toThrow();
  });
});

describe("servidores y avisos", () => {
  it("GET /servers cumple el contrato y marca «online» o «offline» según responda el MCP", async () => {
    const c = await entrar();
    const online = await c.pedir("GET /servers");
    expect(() => EsquemaServidor.parse(online.cuerpo.items[0])).not.toThrow();
    expect(online.cuerpo.items[0]).toMatchObject({
      type: "approval-queue",
      origin: "platform",
      status: "online",
    });
    await mcp.cerrar();
    // El estado se guarda: sin pasar el tiempo de validez, no se vuelve a preguntar al MCP (sigue «online»).
    expect((await c.pedir("GET /servers")).cuerpo.items[0].status).toBe("online");
    // Con la comprobación vieja (más de 5 min), se pregunta de nuevo y ahora no responde.
    await bd.update(servidoresMcp).set({ ultimaComprobacion: new Date(Date.now() - 10 * 60_000) });
    const offline = await c.pedir("GET /servers");
    expect(offline.cuerpo.items[0].status).toBe("offline");
    mcp = new McpFalso(); // para el cierre de afterEach
    await mcp.iniciar();
  });

  it("GET /stats da los días que le quedan al token de Instagram (60 días de vida)", async () => {
    const r = await (await entrar()).pedir("GET /stats");
    expect(() => EsquemaEstadisticas.parse(r.cuerpo)).not.toThrow();
    expect(r.cuerpo.token_expires_in_days).toBe(50);
    expect(r.cuerpo.token_date_missing).toBe(false);
  });

  it("GET /stats avisa de que falta la fecha de emisión (sin ella no se puede avisar de la caducidad)", async () => {
    await bd.update(servidoresMcp).set({ tokenExternoEmitidoEn: null });
    const r = await (await entrar()).pedir("GET /stats");
    expect(() => EsquemaEstadisticas.parse(r.cuerpo)).not.toThrow();
    expect(r.cuerpo).toMatchObject({ token_expires_in_days: null, token_date_missing: true });
  });

  it("GET /stats: un token caducado da 0 días (nunca negativo)", async () => {
    await bd.update(servidoresMcp).set({ tokenExternoEmitidoEn: "2025-01-01" });
    const r = await (await entrar()).pedir("GET /stats");
    expect(r.cuerpo).toMatchObject({ token_expires_in_days: 0, token_date_missing: false });
  });
});

describe("listar y leer publicaciones", () => {
  it("la lista trae el servidor de origen en cada publicación y cumple el contrato", async () => {
    mcp.anadir();
    mcp.anadir({ status: "pending" });
    const r = await (await entrar()).pedir("GET /servers/:sid/posts", undefined, ruta());
    expect(r.status).toBe(200);
    expect(r.cuerpo.items).toHaveLength(2);
    for (const p of r.cuerpo.items) {
      expect(() => EsquemaPost.parse(p)).not.toThrow();
      expect(p).toMatchObject({ server_id: idServidor, server_name: "Instagram RecuperaFit" });
    }
  });

  it("pagina con cursor, filtra por estado y separa la papelera", async () => {
    for (let i = 0; i < 5; i++) mcp.anadir();
    mcp.anadir({ status: "published" });
    mcp.anadir({ trashed_at: new Date().toISOString(), trashed_from_status: "pending_approval" });
    const c = await entrar();
    const p1 = await c.pedir("GET /servers/:sid/posts", undefined, {
      ...ruta(),
      consulta: { limit: "4" },
    });
    expect(p1.cuerpo.items).toHaveLength(4);
    expect(p1.cuerpo.next_cursor).toBe("4");
    const p2 = await c.pedir("GET /servers/:sid/posts", undefined, {
      ...ruta(),
      consulta: { limit: "4", cursor: p1.cuerpo.next_cursor },
    });
    expect(p2.cuerpo.items).toHaveLength(2);
    expect(p2.cuerpo.next_cursor).toBeNull();
    const pub = await c.pedir("GET /servers/:sid/posts", undefined, {
      ...ruta(),
      consulta: { status: "published" },
    });
    expect(pub.cuerpo.items).toHaveLength(1);
    const papelera = await c.pedir("GET /servers/:sid/posts", undefined, {
      ...ruta(),
      consulta: { trashed: "true" },
    });
    expect(papelera.cuerpo.items).toHaveLength(1);
    expect(papelera.cuerpo.items[0].trashed_at).toBeTruthy();
  });

  it("rechaza filtros mal formados antes de molestar al MCP", async () => {
    const c = await entrar();
    const antes = mcp.peticiones.length;
    const consultas: Record<string, string>[] = [
      { status: "inventado" },
      { limit: "0" },
      { limit: "500" },
      { trashed: "quizá" },
    ];
    for (const consulta of consultas) {
      const r = await c.pedir("GET /servers/:sid/posts", undefined, { ...ruta(), consulta });
      expect([r.status, r.cuerpo.code], JSON.stringify(consulta)).toEqual([
        422,
        "validation_failed",
      ]);
    }
    expect(mcp.peticiones.length).toBe(antes);
  });

  it("el detalle devuelve la publicación con su versión en ETag; un id desconocido da 404", async () => {
    const job = mcp.anadir();
    const c = await entrar();
    const r = await c.pedir("GET /servers/:sid/posts/:id", undefined, ruta({ id: job.id }));
    expect(r.cabeceras.get("etag")).toBe('"1"');
    expect(() => EsquemaPost.parse(r.cuerpo)).not.toThrow();
    expect(
      (await c.pedir("GET /servers/:sid/posts/:id", undefined, ruta({ id: crypto.randomUUID() })))
        .status,
    ).toBe(404);
  });
});

describe("acciones sobre una publicación", () => {
  it("editar: exige If-Match, detecta una versión vieja (412 con la versión actual) y registra el actor del panel", async () => {
    const job = mcp.anadir();
    const c = await entrar();
    const sinVersion = await c.pedir(
      "PATCH /servers/:sid/posts/:id",
      { caption: "Nuevo" },
      ruta({ id: job.id }),
    );
    expect([sinVersion.status, sinVersion.cuerpo.code]).toEqual([422, "validation_failed"]);
    const ok = await c.pedir(
      "PATCH /servers/:sid/posts/:id",
      { caption: "Nuevo" },
      { ...ruta({ id: job.id }), version: 1 },
    );
    expect(ok.status).toBe(200);
    expect(ok.cuerpo.request.caption).toBe("Nuevo");
    expect(ok.cuerpo.version).toBe(2);
    // El MCP recibió el actor que puso el PANEL (el correo de la sesión), con la versión en If-Match.
    const llamada = mcp.peticiones.findLast((p) => p.metodo === "PATCH")!;
    expect(llamada.cuerpo).toMatchObject({ actor: CORREO_TITULAR, caption: "Nuevo" });
    expect(llamada.ifMatch).toBe("1");
    const vieja = await c.pedir(
      "PATCH /servers/:sid/posts/:id",
      { caption: "Otro" },
      { ...ruta({ id: job.id }), version: 1 },
    );
    expect([vieja.status, vieja.cuerpo.code, vieja.cuerpo.current_version]).toEqual([
      412,
      "version_conflict",
      2,
    ]);
  });

  it("el navegador NO puede poner el actor ni campos que no existen (422)", async () => {
    const job = mcp.anadir();
    const c = await entrar();
    for (const cuerpo of [
      { caption: "x", actor: "otra-persona@ejemplo.com" },
      { media_url: "https://malo.ejemplo.org/x.jpg" },
      {},
    ]) {
      const r = await c.pedir("PATCH /servers/:sid/posts/:id", cuerpo, {
        ...ruta({ id: job.id }),
        version: 1,
      });
      expect([r.status, r.cuerpo.code], JSON.stringify(cuerpo)).toEqual([422, "validation_failed"]);
    }
    expect(mcp.peticiones.filter((p) => p.metodo === "PATCH")).toHaveLength(0);
  });

  it("un error de validación del MCP se traduce con el campo (p. ej. más de 2200 caracteres)", async () => {
    const job = mcp.anadir();
    const r = await (
      await entrar()
    ).pedir(
      "PATCH /servers/:sid/posts/:id",
      { caption: "x".repeat(2300) },
      { ...ruta({ id: job.id }), version: 1 },
    );
    expect([r.status, r.cuerpo.code, r.cuerpo.errors[0].field]).toEqual([
      422,
      "validation_failed",
      "caption",
    ]);
  });

  it("el resultado de inspeccionar el archivo (media_check) llega al navegador y se traduce a la forma de la interfaz", async () => {
    mcp.anadir({
      media_check: {
        ok: false,
        problems: [{ code: "media_aspect", message: "Aspecto fuera de rango." }],
        warnings: [{ code: "media_small", message: "Ancho pequeño." }],
        info: { width: 300, height: 900, size_mb: 0.4 },
        unverified: ["GOP cerrado"],
        checked_at: "2026-12-01T10:00:00.000Z",
      },
    });
    mcp.anadir(); // un trabajo antiguo, sin media_check
    const r = await (await entrar()).pedir("GET /servers/:sid/posts", undefined, ruta());
    const conCheck = r.cuerpo.items.find((p: { media_check?: unknown }) => p.media_check);
    expect(conCheck).toBeDefined();
    expect(aPublicacion(EsquemaPost.parse(conCheck)).comprobacionMedio).toEqual({
      ok: false,
      problemas: [{ codigo: "media_aspect", mensaje: "Aspecto fuera de rango." }],
      avisos: [{ codigo: "media_small", mensaje: "Ancho pequeño." }],
      medidas: { width: 300, height: 900, size_mb: 0.4 },
      sinVerificar: ["GOP cerrado"],
      comprobadoEn: "2026-12-01T10:00:00.000Z",
    });
    const sinCheck = r.cuerpo.items.find((p: { media_check?: unknown }) => !p.media_check);
    expect(aPublicacion(EsquemaPost.parse(sinCheck)).comprobacionMedio).toBeUndefined();
  });

  it("aprobar un medio que el MCP ya no acepta da 422 media_not_accepted y no aprueba", async () => {
    const job = mcp.anadir();
    mcp.rechazarMedioAlAprobar = true;
    const r = await (
      await entrar()
    ).pedir("POST /servers/:sid/posts/:id/approve", {}, { ...ruta({ id: job.id }), version: 1 });
    expect([r.status, r.cuerpo.code]).toEqual([422, "media_not_accepted"]);
    expect(job.status).toBe("pending_approval");
  });

  it("aprobar: pasa a «pending»; con fecha demasiado próxima da 422 publish_at_too_soon y «publicar ya» lo resuelve", async () => {
    const proximo = mcp.anadir({ publish_at: new Date(Date.now() + 30_000).toISOString() });
    const c = await entrar();
    const tarde = await c.pedir(
      "POST /servers/:sid/posts/:id/approve",
      {},
      { ...ruta({ id: proximo.id }), version: 1 },
    );
    expect([tarde.status, tarde.cuerpo.code]).toEqual([422, "publish_at_too_soon"]);
    const ya = await c.pedir(
      "POST /servers/:sid/posts/:id/approve",
      { publish_now: true },
      { ...ruta({ id: proximo.id }), version: 1 },
    );
    expect([ya.status, ya.cuerpo.status, ya.cuerpo.approved_by]).toEqual([
      200,
      "pending",
      CORREO_TITULAR,
    ]);
    const normal = mcp.anadir();
    const ok = await c.pedir(
      "POST /servers/:sid/posts/:id/approve",
      {},
      { ...ruta({ id: normal.id }), version: 1 },
    );
    expect(ok.cuerpo.status).toBe("pending");
    // Aprobar algo que ya no está pendiente → 409.
    const dos = await c.pedir(
      "POST /servers/:sid/posts/:id/approve",
      {},
      { ...ruta({ id: normal.id }), version: 2 },
    );
    expect([dos.status, dos.cuerpo.code]).toEqual([409, "conflict"]);
  });

  it("rechazar exige motivo (≤ 500); deshacer la aprobación devuelve a «pendiente de aprobar»", async () => {
    const a = mcp.anadir();
    const b = mcp.anadir();
    const c = await entrar();
    const sinMotivo = await c.pedir(
      "POST /servers/:sid/posts/:id/reject",
      { reason: "  " },
      { ...ruta({ id: a.id }), version: 1 },
    );
    expect(sinMotivo.status).toBe(422);
    const demasiado = await c.pedir(
      "POST /servers/:sid/posts/:id/reject",
      { reason: "x".repeat(501) },
      { ...ruta({ id: a.id }), version: 1 },
    );
    expect(demasiado.status).toBe(422);
    const rechazada = await c.pedir(
      "POST /servers/:sid/posts/:id/reject",
      { reason: "No encaja" },
      { ...ruta({ id: a.id }), version: 1 },
    );
    expect([rechazada.cuerpo.status, rechazada.cuerpo.rejection_reason]).toEqual([
      "rejected",
      "No encaja",
    ]);
    await c.pedir(
      "POST /servers/:sid/posts/:id/approve",
      {},
      { ...ruta({ id: b.id }), version: 1 },
    );
    const deshecha = await c.pedir("POST /servers/:sid/posts/:id/unapprove", undefined, {
      ...ruta({ id: b.id }),
      version: 2,
    });
    expect(deshecha.cuerpo.status).toBe("pending_approval");
  });

  it("reabrir un rechazo lo devuelve a «pendiente de aprobar» sin el motivo; solo vale desde rechazada y queda en la auditoría", async () => {
    const a = mcp.anadir();
    const sinRechazar = mcp.anadir();
    const c = await entrar();
    const rechazada = await c.pedir(
      "POST /servers/:sid/posts/:id/reject",
      { reason: "Me equivoqué" },
      { ...ruta({ id: a.id }), version: 1 },
    );
    expect(rechazada.cuerpo.status).toBe("rejected");

    const reabierta = await c.pedir("POST /servers/:sid/posts/:id/reopen", undefined, {
      ...ruta({ id: a.id }),
      version: rechazada.cuerpo.version,
    });
    expect(reabierta.status).toBe(200);
    expect(reabierta.cuerpo.status).toBe("pending_approval");
    expect(reabierta.cuerpo.rejection_reason).toBeUndefined();
    expect(EsquemaPost.parse(reabierta.cuerpo).status).toBe("pending_approval");

    // Una que nunca se rechazó, o una versión vieja, no se pueden reabrir.
    const noRechazada = await c.pedir("POST /servers/:sid/posts/:id/reopen", undefined, {
      ...ruta({ id: sinRechazar.id }),
      version: 1,
    });
    expect([noRechazada.status, noRechazada.cuerpo.code]).toEqual([409, "conflict"]);
    // Sin sesión o sin CSRF no se puede.
    expect(
      (
        await new ClientePrueba(srv).pedir("POST /servers/:sid/posts/:id/reopen", undefined, {
          ...ruta({ id: a.id }),
          version: 1,
        })
      ).status,
    ).toBe(401);
    const acciones = (await bd.select().from(auditoria)).map((f) => f.accion);
    expect(acciones).toContain("publicacion.reabrir");
  });

  it("reintentar un fallo lo devuelve a «pendiente de aprobar» sin el error; solo vale desde fallida y queda en la auditoría", async () => {
    const fallida = mcp.anadir({ status: "failed", error: "Meta no respondió" });
    const pendiente = mcp.anadir();
    const c = await entrar();
    const r = await c.pedir("POST /servers/:sid/posts/:id/retry", undefined, {
      ...ruta({ id: fallida.id }),
      version: 1,
    });
    expect(r.status).toBe(200);
    expect(r.cuerpo.status).toBe("pending_approval");
    expect(r.cuerpo.error).toBeUndefined();
    expect(EsquemaPost.parse(r.cuerpo).status).toBe("pending_approval");
    // Lo que no está fallido no se reintenta; sin sesión tampoco.
    const no = await c.pedir("POST /servers/:sid/posts/:id/retry", undefined, {
      ...ruta({ id: pendiente.id }),
      version: 1,
    });
    expect([no.status, no.cuerpo.code]).toEqual([409, "conflict"]);
    expect(
      (
        await new ClientePrueba(srv).pedir("POST /servers/:sid/posts/:id/retry", undefined, {
          ...ruta({ id: fallida.id }),
          version: 1,
        })
      ).status,
    ).toBe(401);
    const acciones = (await bd.select().from(auditoria)).map((f) => f.accion);
    expect(acciones).toContain("publicacion.reintentar");
  });

  it("papelera: enviar, restaurar, eliminar para siempre (solo desde la papelera) y vaciar", async () => {
    const a = mcp.anadir();
    const b = mcp.anadir();
    const c = await entrar();
    const sinPapelera = await c.pedir("DELETE /servers/:sid/posts/:id", undefined, {
      ...ruta({ id: a.id }),
      version: 1,
    });
    expect([sinPapelera.status, sinPapelera.cuerpo.code]).toEqual([409, "conflict"]);
    const enPapelera = await c.pedir("POST /servers/:sid/posts/:id/trash", undefined, {
      ...ruta({ id: a.id }),
      version: 1,
    });
    expect(enPapelera.cuerpo.trashed_at).toBeTruthy();
    const vuelta = await c.pedir("POST /servers/:sid/posts/:id/restore", undefined, {
      ...ruta({ id: a.id }),
      version: 2,
    });
    expect(vuelta.cuerpo.trashed_at).toBeUndefined();
    await c.pedir("POST /servers/:sid/posts/:id/trash", undefined, {
      ...ruta({ id: a.id }),
      version: 3,
    });
    const borrada = await c.pedir("DELETE /servers/:sid/posts/:id", undefined, {
      ...ruta({ id: a.id }),
      version: 4,
    });
    expect(borrada.status).toBe(204);
    await c.pedir("POST /servers/:sid/posts/:id/trash", undefined, {
      ...ruta({ id: b.id }),
      version: 1,
    });
    const vaciada = await c.pedir("POST /servers/:sid/trash/empty", {}, ruta());
    expect(vaciada.cuerpo).toEqual({ deleted: 1 });
    expect(mcp.jobs).toHaveLength(0);
  });

  it("las acciones que modifican exigen el token CSRF también aquí", async () => {
    const job = mcp.anadir();
    const r = await (
      await entrar()
    ).pedir(
      "POST /servers/:sid/posts/:id/approve",
      {},
      { ...ruta({ id: job.id }), version: 1, sinCsrf: true },
    );
    expect([r.status, r.cuerpo.code]).toEqual([403, "csrf_invalid"]);
    expect(mcp.peticiones.filter((p) => p.metodo === "POST")).toHaveLength(0);
  });

  it("queda en la auditoría quién hizo qué, SIN el contenido ni el motivo del rechazo", async () => {
    const job = mcp.anadir({
      request: {
        media_type: "IMAGE",
        media_url: "https://cdn.ejemplo.org/a.jpg",
        caption: "Texto secreto del pie",
      },
    });
    const c = await entrar();
    await c.pedir(
      "PATCH /servers/:sid/posts/:id",
      { caption: "Pie nuevo muy privado" },
      { ...ruta({ id: job.id }), version: 1 },
    );
    await c.pedir(
      "POST /servers/:sid/posts/:id/reject",
      { reason: "Motivo confidencial" },
      { ...ruta({ id: job.id }), version: 2 },
    );
    const filas = (await bd.select().from(auditoria)).filter((f) => f.servidor === idServidor);
    expect(filas.map((f) => f.accion)).toEqual(
      expect.arrayContaining(["publicacion.editar", "publicacion.rechazar"]),
    );
    expect(filas.every((f) => f.referencia === job.id && f.propietario === idTitular)).toBe(true);
    const texto = JSON.stringify(filas);
    for (const secreto of [
      "Texto secreto del pie",
      "Pie nuevo muy privado",
      "Motivo confidencial",
    ]) {
      expect(texto).not.toContain(secreto);
    }
    expect(filas.find((f) => f.accion === "publicacion.editar")!.detalles).toEqual({
      version: 2,
      campos: ["caption"],
    });
  });
});

describe("fallos del MCP", () => {
  it("si el MCP falla (500), rechaza el token (403) o no está, la persona ve un 502 genérico, sin detalles", async () => {
    const c = await entrar();
    const original = console.error;
    console.error = () => undefined;
    try {
      mcp.forzarEstado = 500;
      const a = await c.pedir("GET /servers/:sid/posts", undefined, ruta());
      expect([a.status, a.cuerpo.code]).toEqual([502, "upstream_error"]);
      expect(JSON.stringify(a.cuerpo)).not.toContain("secreto-interno");
      mcp.forzarEstado = 403; // token mal puesto
      expect((await c.pedir("GET /servers/:sid/posts", undefined, ruta())).cuerpo.code).toBe(
        "upstream_error",
      );
      mcp.forzarEstado = null;
      await mcp.cerrar();
      expect((await c.pedir("GET /servers/:sid/posts", undefined, ruta())).cuerpo.code).toBe(
        "upstream_error",
      );
    } finally {
      console.error = original;
      mcp = new McpFalso();
      await mcp.iniciar();
    }
  });

  it("si el MCP contesta algo que no cumple el contrato, no se reenvía: 502", async () => {
    const job = mcp.anadir();
    (job as unknown as { status: string }).status = "inventado";
    const original = console.error;
    console.error = () => undefined;
    try {
      const r = await (
        await entrar()
      ).pedir("GET /servers/:sid/posts/:id", undefined, ruta({ id: job.id }));
      expect([r.status, r.cuerpo.code]).toEqual([502, "upstream_error"]);
    } finally {
      console.error = original;
    }
  });
});

describe("tiempo real (SSE)", () => {
  /** Lee del flujo hasta que llegue un evento (o se agote el tiempo). */
  async function esperarEvento(
    lector: ReadableStreamDefaultReader<Uint8Array>,
    analizador: AnalizadorSse,
    ms = 3000,
  ) {
    const limite = Date.now() + ms;
    const dec = new TextDecoder();
    while (Date.now() < limite) {
      const { value, done } = await Promise.race([
        lector.read(),
        new Promise<{ value: undefined; done: true }>((r) =>
          setTimeout(() => r({ value: undefined, done: true }), 500),
        ),
      ]);
      if (value) {
        const [ev] = analizador.empujar(dec.decode(value));
        if (ev) return ev;
      }
      if (done && !value) continue;
    }
    return null;
  }
  async function esperar(condicion: () => boolean, ms = 3000) {
    const limite = Date.now() + ms;
    while (!condicion() && Date.now() < limite) await new Promise((r) => setTimeout(r, 20));
    return condicion();
  }

  it("la persona recibe los eventos de su servidor con server_id, y solo hay UNA conexión con el MCP aunque haya varias pestañas", async () => {
    const c1 = await entrar();
    const c2 = await entrar();
    const a = new AbortController();
    const b = new AbortController();
    const r1 = await c1.pedir("GET /events", undefined, { crudo: true, señal: a.signal });
    // La segunda pestaña (otra sesión) también se suscribe; solo nos importa que no abra otra conexión con el MCP.
    await c2.pedir("GET /events", undefined, { crudo: true, señal: b.signal });
    expect(r1.cabeceras.get("content-type")).toBe("text/event-stream");
    expect(r1.cabeceras.get("cache-control")).toContain("no-cache");
    expect(await esperar(() => mcp.conexionesSse() === 1)).toBe(true);
    await new Promise((r) => setTimeout(r, 100)); // por si la segunda pestaña abriera otra (no debe)
    expect(mcp.conexionesSse()).toBe(1);

    const lector = r1.respuesta!.body!.getReader();
    const analizador = new AnalizadorSse();
    const job = mcp.anadir();
    mcp.emitir("job.created", job);
    const ev = await esperarEvento(lector, analizador);
    expect(ev?.nombre).toBe("job.created");
    const carga = JSON.parse(ev!.datos);
    expect(() => EsquemaEventoPost.parse(carga)).not.toThrow();
    expect(carga.job).toMatchObject({
      id: job.id,
      server_id: idServidor,
      server_name: "Instagram RecuperaFit",
    });

    // Al cerrar las dos pestañas, el panel cierra su conexión con el MCP.
    a.abort();
    b.abort();
    expect(await esperar(() => mcp.conexionesSse() === 0)).toBe(true);
    expect(srv.eventos.conexionesAbiertas()).toBe(0);
  });

  it("nadie recibe los eventos de los servidores de otra persona", async () => {
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    const ajeno = new McpFalso();
    await ajeno.iniciar();
    try {
      await registrarServidorCola(bd, srv.boveda, {
        propietario: "otra",
        nombre: "Ajeno",
        slug: "ajeno",
        urlAdmin: ajeno.url,
        tokenAdmin: TOKEN_ADMIN_PRUEBA,
      });
      const a = new AbortController();
      const r = await (
        await entrar()
      ).pedir("GET /events", undefined, { crudo: true, señal: a.signal });
      expect(await esperar(() => mcp.conexionesSse() === 1)).toBe(true);
      // El servidor ajeno NO tiene ninguna conexión: la persona no está suscrita a él.
      expect(ajeno.conexionesSse()).toBe(0);
      ajeno.emitir("job.created", ajeno.anadir());
      const lector = r.respuesta!.body!.getReader();
      const ev = await esperarEvento(lector, new AnalizadorSse(), 600);
      expect(ev).toBeNull();
      a.abort();
    } finally {
      await ajeno.cerrar();
    }
  });

  it("sin sesión no hay tiempo real, y cada persona tiene un máximo de conexiones abiertas", async () => {
    expect(
      (await new ClientePrueba(srv).pedir("GET /events", undefined, { crudo: true })).status,
    ).toBe(401);
    const c = await entrar();
    const cortes: AbortController[] = [];
    for (let i = 0; i < 5; i++) {
      const a = new AbortController();
      cortes.push(a);
      expect(
        (await c.pedir("GET /events", undefined, { crudo: true, señal: a.signal })).status,
      ).toBe(200);
    }
    const sexta = await c.pedir("GET /events", undefined, { crudo: true });
    expect([sexta.status]).toEqual([429]);
    cortes.forEach((a) => a.abort());
    await esperar(() => srv.eventos.conexionesAbiertas() === 0);
  });

  it("si la conexión con el MCP se corta, el panel la repara solo", async () => {
    const c = await entrar();
    const a = new AbortController();
    await c.pedir("GET /events", undefined, { crudo: true, señal: a.signal });
    expect(await esperar(() => mcp.conexionesSse() === 1)).toBe(true);
    // El MCP corta la conexión (reinicio): el panel vuelve a abrirla.
    for (const r of (mcp as unknown as { sse: Set<{ end(): void }> }).sse) r.end();
    expect(await esperar(() => mcp.conexionesSse() === 1, 4000)).toBe(true);
    a.abort();
  });
});
