/**
 * Servidores MCP de EJEMPLO (mock): simula la lista de servidores, sus herramientas, la
 * comprobación de conexión y el alta de servidores externos con la declaración de confianza.
 * Reproduce las reglas del doc 12 y de la API del panel (doc 15): sin declaración no se guarda,
 * y las direcciones internas o sin HTTPS se rechazan.
 */
import { ErrorFuente } from "../errores";
import type { FuenteServidores } from "../fuente";
import {
  ANTELACIONES_AVISO,
  type CaducidadInstagram,
  type DeclaracionFirmada,
  type EntradaActividad,
  type ExternoDePlataforma,
  type HerramientaMcp,
  type HostBloqueado,
  type ModuloServidor,
  type SeccionServidores,
  type ServidorMcp,
} from "../tipos";
import { CATEGORIAS_SERVIDOR } from "@/lib/categoriasServidor";
import { dominioDe, slugDe, urlServidorPermitida } from "@/lib/urlServidor";
import { LATENCIA_MS } from "./datosDemo";

/** Versión del texto de la declaración de confianza que se guarda junto a la firma (doc 12 §4). */
const VERSION_DECLARACION = "1";

/** Herramientas del servidor de Instagram (las del MCP v1.1.0; el texto lo escribe el propio servidor). */
const HERRAMIENTAS_INSTAGRAM: HerramientaMcp[] = [
  {
    nombre: "schedule_instagram_post",
    permitida: true,
    descripcion:
      "Propone una imagen, Reel o Story. Con la aprobación humana activada, queda en pending_approval hasta que una persona la apruebe.",
    esquema: {
      type: "object",
      required: ["media_url"],
      properties: {
        media_type: { enum: ["IMAGE", "REELS", "STORIES"], default: "IMAGE" },
        media_url: { type: "string", format: "uri", description: "URL pública HTTPS del medio" },
        caption: { type: "string", maxLength: 2200 },
        alt_text: { type: "string", maxLength: 1000 },
        share_to_feed: { type: "boolean" },
        publish_at: { type: "string", format: "date-time" },
      },
    },
  },
  {
    nombre: "get_scheduled_post_status",
    permitida: true,
    descripcion:
      "Devuelve el estado de una publicación; si fue rechazada, incluye el motivo para que el agente pueda corregirla.",
    esquema: {
      type: "object",
      required: ["job_id"],
      properties: { job_id: { type: "string", format: "uuid" } },
    },
  },
];

/** Herramienta del servidor externo de ejemplo. */
const ACTIVIDAD_EJEMPLO: EntradaActividad[] = Array.from({ length: 8 }, (_, i) => ({
  id: `act-${i + 1}`,
  cuando: new Date(Date.UTC(2026, 11, 1, 10, 0) - i * 3_600_000).toISOString(),
  tokenId: "t-demo",
  tokenNombre: "Claude Desktop",
  accion: i === 5 ? "acceso" : "tools/call",
  herramienta: i === 5 ? null : "schedule_instagram_post",
  resultado: i === 3 ? "denegado" : "ok",
  duracionMs: 120 + i * 15,
  codigo: i === 3 ? "tool_not_allowed" : null,
}));

const HERRAMIENTAS_EJEMPLO: HerramientaMcp[] = [
  {
    nombre: "echo",
    permitida: true,
    descripcion: "Devuelve el mismo texto que recibe (herramienta de ejemplo).",
    esquema: { type: "object", required: ["texto"], properties: { texto: { type: "string" } } },
  },
];

export interface OpcionesServidoresMock {
  latenciaMs?: number;
  ahora?: () => Date;
  /** Añade un servidor externo que cambió sus herramientas y requiere reconfirmar (por defecto, no). */
  externoCambiado?: boolean;
  /** Añade un servidor multiuso («Mi servidor multiuso») para probar la pestaña «Módulos» (por defecto, no). */
  multiuso?: boolean;
}

/** Módulos de ejemplo del servidor multiuso (mismo esquema que `GET /servers/:id/modules`). */
const MODULOS_BASE: Record<"es" | "en", ModuloServidor[]> = {
  es: [
    {
      id: "notify",
      nombre: "Avisos al móvil",
      descripcion: "Tu agente te avisa en tu móvil por Telegram.",
      activado: false,
      herramientas: [{ nombre: "notify_me", descripcion: "Te envía un aviso" }],
      botones: [{ id: "send_test", etiqueta: "Enviar aviso de prueba" }],
      campos: [
        {
          nombre: "telegram_token",
          tipo: "texto",
          secreto: true,
          obligatorio: true,
          max: 200,
          etiqueta: "Token del bot de Telegram",
          hostPermitido: null,
          grupo: { id: "telegram", etiqueta: "Telegram" },
          accion: null,
          guardado: false,
          valor: null,
        },
        {
          nombre: "chat_id",
          tipo: "texto",
          secreto: false,
          obligatorio: true,
          max: 50,
          etiqueta: "ID del chat",
          hostPermitido: null,
          grupo: { id: "telegram", etiqueta: "Telegram" },
          accion: { id: "detect_telegram_chat", etiqueta: "Detectar mi chat" },
          guardado: false,
          valor: null,
        },
        {
          nombre: "ntfy_topic",
          tipo: "texto",
          secreto: true,
          obligatorio: false,
          max: 64,
          etiqueta: "Tema secreto (16-64 caracteres)",
          hostPermitido: null,
          grupo: { id: "ntfy", etiqueta: "ntfy" },
          accion: null,
          guardado: false,
          valor: null,
        },
        {
          nombre: "ntfy_server",
          tipo: "url",
          secreto: false,
          obligatorio: false,
          max: 200,
          etiqueta: "Servidor (opcional; por defecto ntfy.sh)",
          hostPermitido: null,
          grupo: { id: "ntfy", etiqueta: "ntfy" },
          accion: null,
          guardado: false,
          valor: null,
        },
      ],
    },
    {
      id: "webhook",
      nombre: "Webhook saliente",
      descripcion: "Envía avisos a una dirección web que tú eliges (siempre con tu aprobación).",
      activado: false,
      herramientas: [{ nombre: "send_webhook", descripcion: "Propone un envío" }],
      botones: [],
      campos: [
        {
          nombre: "url",
          tipo: "url",
          secreto: false,
          obligatorio: true,
          max: 300,
          etiqueta: "Dirección de destino",
          hostPermitido: null,
          grupo: null,
          accion: null,
          guardado: false,
          valor: null,
        },
        {
          nombre: "signing_secret",
          tipo: "texto",
          secreto: true,
          obligatorio: false,
          max: 200,
          etiqueta: "Secreto de firma (opcional)",
          hostPermitido: null,
          grupo: null,
          accion: null,
          guardado: false,
          valor: null,
        },
      ],
    },
  ],
  en: [],
};
MODULOS_BASE.en = MODULOS_BASE.es.map((m) => ({
  ...m,
  nombre: m.id === "notify" ? "Mobile notifications" : "Outgoing webhook",
  botones: m.botones.map((b) => ({ ...b, etiqueta: "Send test notification" })),
  descripcion:
    m.id === "notify"
      ? "Your agent notifies you on your phone via Telegram."
      : "Sends notices to a web address you choose (always with your approval).",
  campos: m.campos.map((c) => ({
    ...c,
    etiqueta:
      {
        telegram_token: "Telegram bot token",
        chat_id: "Chat ID",
        url: "Destination address",
        signing_secret: "Signing secret (optional)",
      }[c.nombre] ?? c.etiqueta,
  })),
}));

/** Crea una fuente de servidores NUEVA con su propio estado (cada prueba usa la suya). */
export function crearFuenteServidoresMock(opciones: OpcionesServidoresMock = {}): FuenteServidores {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  const t0 = reloj().getTime();
  const iso = (ms: number) => new Date(ms).toISOString();

  let servidores: ServidorMcp[] = [
    {
      id: "s-instagram",
      nombre: "Instagram RecuperaFit",
      slug: "instagram",
      origen: "platform",
      tipo: "approval-queue",
      transporte: "sse",
      estado: "online",
      categoria: "social",
      conectado: true,
      version: 1,
      tokenEmitidoEn: iso(t0 - 40 * 86_400_000).slice(0, 10),
      tokenDiasRestantes: 20,
      tokenValidoDias: 60,
      tokenAvisoDias: 14,
      herramientas: 2,
      ultimaComprobacion: iso(t0 - 12_000),
    },
    {
      id: "s-ejemplo",
      nombre: "Ejemplo genérico",
      slug: "ejemplo",
      origen: "external",
      tipo: "generic",
      transporte: "streamable-http",
      estado: "offline",
      // Caído desde hace 12 min: en la demo se ve el aviso amarillo de «no hay de qué preocuparse».
      caidoDesde: iso(t0 - 12 * 60_000),
      categoria: "otros",
      conectado: true,
      version: 1,
      herramientas: null,
      ultimaComprobacion: iso(t0 - 3 * 60_000),
      declaracion: {
        aceptadaEn: iso(t0 - 2 * 86_400_000),
        host: "mcp.ejemplo.org",
        version: VERSION_DECLARACION,
      },
    },
  ];
  // Solo si se pide: un servidor multiuso para probar la pestaña «Módulos».
  if (opciones.multiuso) {
    servidores.push({
      id: "s-multiuso",
      nombre: "Mi servidor multiuso",
      slug: "mi-servidor-multiuso",
      origen: "platform",
      tipo: "multipurpose",
      transporte: "streamable-http",
      estado: "online",
      categoria: "otros",
      conectado: true,
      version: 1,
      tokenEmitidoEn: null,
      tokenDiasRestantes: null,
      tokenValidoDias: 60,
      tokenAvisoDias: null,
      herramientas: null,
      ultimaComprobacion: iso(t0 - 12_000),
    });
  }
  // Solo si se pide: un externo que cambió sus herramientas y hay que reconfirmar (BE-6, 6.6). Así las pruebas que
  // cuentan servidores no dependen de él.
  if (opciones.externoCambiado) {
    servidores.push({
      // Un externo que cambió sus herramientas desde que se firmó: no se puede usar hasta reconfirmarlo (BE-6, 6.6).
      id: "s-notas",
      nombre: "Notas externas",
      slug: "notas",
      origen: "external",
      tipo: "generic",
      transporte: "streamable-http",
      estado: "online",
      categoria: "notas",
      conectado: true,
      version: 3,
      herramientas: 3,
      ultimaComprobacion: iso(t0 - 4 * 60_000),
      requiereReconfirmacion: true,
      declaracion: {
        aceptadaEn: iso(t0 - 9 * 86_400_000),
        host: "mcp.notas-ejemplo.com",
        version: VERSION_DECLARACION,
      },
    });
  }
  // Registro de declaraciones firmadas (solo de añadir; al quitar un servidor quedan revocadas, no se borran).
  const firmadas: DeclaracionFirmada[] = [];
  const firmar = (s: ServidorMcp, motivo: DeclaracionFirmada["motivo"], aceptadaEn: string) => {
    firmadas.push({
      id: `d-${firmadas.length + 1}`,
      secuencia: firmadas.length + 1,
      servidorId: s.id,
      servidorNombre: s.nombre,
      host: s.declaracion?.host ?? "",
      url: `https://${s.declaracion?.host ?? ""}/mcp`,
      textoVersion: `${VERSION_DECLARACION}/es`,
      motivo,
      aceptadaEn,
      revocadaEn: null,
    });
  };
  servidores
    .filter((s) => s.declaracion)
    .sort((a, b) => a.declaracion!.aceptadaEn.localeCompare(b.declaracion!.aceptadaEn))
    .forEach((s) => firmar(s, "alta", s.declaracion!.aceptadaEn));

  // Control del titular (BE-6, 6.8): los externos de otras personas y la lista de dominios bloqueados.
  const externosAjenos: ExternoDePlataforma[] = [
    {
      id: "x-marta",
      nombre: "Notas de Marta",
      slug: "notas-de-marta",
      host: "mcp.marta-notas.com",
      propietarioCorreo: "marta@ejemplo.com",
      conectado: true,
      estado: "online",
      herramientas: 4,
      requiereReconfirmacion: false,
      desactivadoPorTitular: false,
      hostBloqueado: false,
      creadoEn: iso(t0 - 6 * 86_400_000),
    },
  ];
  let hostsBloqueados: HostBloqueado[] = [];
  const bloqueadoPorLista = (host: string) =>
    hostsBloqueados.some((b) => host === b.host || host.endsWith(`.${b.host}`));
  /** Recalcula las marcas de bloqueo tras cambiar la lista. */
  const reaplicarBloqueos = () => {
    for (const s of servidores)
      if (s.origen === "external") s.hostBloqueado = bloqueadoPorLista(s.declaracion?.host ?? "");
    for (const x of externosAjenos) x.hostBloqueado = bloqueadoPorLista(x.host);
  };
  /** Permisos por herramienta de cada servidor (`null` = todas). */
  const politicas = new Map<string, string[] | null>();
  /** Cuántas veces se ha reintentado cada servidor caído (el segundo intento «funciona»). */
  const reintentos = new Map<string, number>();

  // Estado de los módulos del multiuso: lo guardado por módulo (los secretos se «guardan» pero nunca se leen).
  const guardados = new Map<string, { valores: Record<string, string | number | boolean> }>();
  const requerirMultiuso = (id: string): ServidorMcp => {
    const s = requerir(id);
    if (s.tipo !== "multipurpose") throw new ErrorFuente("no_existe");
    if (!s.conectado) throw new ErrorFuente("estado");
    return s;
  };
  const verModulo = (id: string, base: ModuloServidor): ModuloServidor => {
    const g = guardados.get(`${id}:${base.id}`);
    return {
      ...structuredClone(base),
      activado: g !== undefined,
      campos: base.campos.map((c) => ({
        ...c,
        guardado: c.secreto && g?.valores[c.nombre] !== undefined,
        valor: c.secreto ? null : (g?.valores[c.nombre] ?? null),
      })),
    };
  };

  /** Aplica fecha de emisión, «válido por» y aviso (mismas reglas que el servidor real) y recalcula los días. */
  const aplicarCaducidad = (s: ServidorMcp, c: CaducidadInstagram) => {
    if (c.emitidoEn !== undefined) {
      const f = c.emitidoEn;
      if (f !== null) {
        const ms = Date.parse(`${f}T00:00:00Z`);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(f) ||
          Number.isNaN(ms) ||
          ms > reloj().getTime() + 86_400_000
        )
          throw new ErrorFuente("validacion", { campo: "token_issued_on", motivo: "invalid" });
      }
      s.tokenEmitidoEn = f;
    }
    if (c.validoDias !== undefined) {
      if (!Number.isInteger(c.validoDias) || c.validoDias < 1 || c.validoDias > 3650)
        throw new ErrorFuente("validacion", { campo: "token_valid_days", motivo: "invalid" });
      s.tokenValidoDias = c.validoDias;
    }
    if (c.avisoDias !== undefined) {
      if (c.avisoDias !== null && !ANTELACIONES_AVISO.includes(c.avisoDias as 3))
        throw new ErrorFuente("validacion", { campo: "token_warning_days", motivo: "invalid" });
      if (c.avisoDias !== null && !(c.emitidoEn !== undefined ? c.emitidoEn : s.tokenEmitidoEn))
        throw new ErrorFuente("validacion", { campo: "token_issued_on", motivo: "required" });
      s.tokenAvisoDias = c.avisoDias;
    }
    s.tokenDiasRestantes = s.tokenEmitidoEn
      ? Math.max(
          0,
          (s.tokenValidoDias ?? 60) -
            Math.floor(
              (reloj().getTime() - Date.parse(`${s.tokenEmitidoEn}T00:00:00Z`)) / 86_400_000,
            ),
        )
      : null;
  };

  const requerir = (id: string): ServidorMcp => {
    const s = servidores.find((x) => x.id === id);
    if (!s) throw new ErrorFuente("no_existe");
    return s;
  };

  return {
    async modulos(id, idioma) {
      await esperar();
      requerirMultiuso(id);
      return MODULOS_BASE[idioma].map((m) => verModulo(id, m));
    },
    async guardarModulo(id, modulo, valores, idioma, caducidad) {
      await esperar();
      const srvMulti = requerirMultiuso(id);
      const base = MODULOS_BASE[idioma].find((m) => m.id === modulo);
      if (!base) throw new ErrorFuente("no_existe");
      const previo = guardados.get(`${id}:${modulo}`)?.valores ?? {};
      const nuevos = { ...previo, ...valores };
      // Mismas reglas que el MCP: los campos obligatorios, con valor (un secreto ya guardado vale).
      const falta = base.campos.find(
        (c) => c.obligatorio && (nuevos[c.nombre] === undefined || nuevos[c.nombre] === ""),
      );
      if (falta) throw new ErrorFuente("validacion", { campo: falta.nombre, motivo: "required" });
      if (caducidad && modulo === "instagram") aplicarCaducidad(srvMulti, caducidad);
      guardados.set(`${id}:${modulo}`, { valores: nuevos });
      return verModulo(id, base);
    },
    async ejecutarAccionModulo(id, modulo, accion, valores): Promise<Record<string, string>> {
      await esperar();
      requerirMultiuso(id);
      if (modulo === "notify" && accion === "send_test") {
        if (guardados.get(`${id}:${modulo}`) === undefined)
          throw new ErrorFuente("validacion", { campo: "channel", motivo: "not_configured" });
        return { sent: "telegram", failed: "" };
      }
      if (modulo !== "notify" || accion !== "detect_telegram_chat")
        throw new ErrorFuente("no_existe");
      // Como el MCP real: hace falta el token (escrito ahora o ya guardado) y que el bot haya recibido un mensaje.
      const hayToken =
        (typeof valores["telegram_token"] === "string" && valores["telegram_token"] !== "") ||
        guardados.get(`${id}:${modulo}`)?.valores["telegram_token"] !== undefined;
      if (!hayToken)
        throw new ErrorFuente("validacion", { campo: "telegram_token", motivo: "required" });
      return { chat_id: "123456789", name: "Javier" };
    },
    async quitarModulo(id, modulo) {
      await esperar();
      requerirMultiuso(id);
      guardados.delete(`${id}:${modulo}`);
    },
    async listar() {
      await esperar();
      return structuredClone(servidores);
    },

    async secciones() {
      await esperar();
      const secciones: SeccionServidores[] = [];
      for (const categoria of CATEGORIAS_SERVIDOR) {
        const delaCategoria = servidores.filter((s) => s.categoria === categoria && s.conectado);
        if (delaCategoria.length === 0) continue;
        const lista = [...delaCategoria].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
        const servidoresSeccion = lista.map((s) => ({
          id: s.id,
          nombre: s.nombre,
          slug: s.slug,
          origen: s.origen,
          tipo: s.tipo,
          estado: s.estado,
          caidoDesde: s.estado === "offline" ? (s.caidoDesde ?? null) : null,
          // Igual que `resumenCola`: el ejemplo tiene 2 pendientes por servidor con cola.
          pendientes: s.tipo === "approval-queue" && s.estado === "online" ? 2 : null,
        }));
        const conocidos = servidoresSeccion.map((s) => s.pendientes).filter((n) => n !== null);
        secciones.push({
          categoria,
          pendientes: conocidos.length ? conocidos.reduce((a, b) => a + b, 0) : null,
          servidores: servidoresSeccion,
        });
      }
      return secciones;
    },

    async obtener(id) {
      await esperar();
      return structuredClone(requerir(id));
    },

    async editar(id, version, cambios) {
      await esperar();
      const s = requerir(id);
      if (version !== s.version) throw new ErrorFuente("version", { versionActual: s.version });
      const nombre = cambios.nombre?.trim();
      if (
        (cambios.nombre !== undefined && (!nombre || nombre.length > 60)) ||
        (cambios.categoria !== undefined && !CATEGORIAS_SERVIDOR.includes(cambios.categoria)) ||
        (cambios.nombre === undefined &&
          cambios.categoria === undefined &&
          cambios.tokenEmitidoEn === undefined &&
          cambios.tokenValidoDias === undefined &&
          cambios.tokenAvisoDias === undefined)
      ) {
        throw new ErrorFuente("validacion");
      }
      if (nombre) s.nombre = nombre;
      if (cambios.categoria) s.categoria = cambios.categoria;
      if (
        cambios.tokenEmitidoEn !== undefined ||
        cambios.tokenValidoDias !== undefined ||
        cambios.tokenAvisoDias !== undefined
      ) {
        if (s.tipo !== "approval-queue" && s.tipo !== "multipurpose")
          throw new ErrorFuente("validacion");
        aplicarCaducidad(s, {
          emitidoEn: cambios.tokenEmitidoEn,
          validoDias: cambios.tokenValidoDias,
          avisoDias: cambios.tokenAvisoDias,
        });
      }
      s.version += 1;
      return structuredClone(s);
    },

    async registrar(s) {
      await esperar();
      // Reautenticación (simulada, como en el alta de externos).
      if (s.clave.length === 0 || s.clave === "incorrecta") throw new ErrorFuente("clave");
      const nombre = s.nombre.trim();
      const slug = s.slug?.trim() || slugDe(nombre);
      if (
        nombre === "" ||
        nombre.length > 60 ||
        !/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug) ||
        s.tokenAdmin.length < 32 ||
        (s.urlMcp === undefined) !== (s.tokenMcp === undefined) ||
        (s.tokenMcp !== undefined && (s.tokenMcp.length < 32 || s.tokenMcp === s.tokenAdmin))
      ) {
        throw new ErrorFuente("validacion");
      }
      if (servidores.some((x) => x.slug === slug)) throw new ErrorFuente("estado");
      // Como el servidor real: antes de guardar, comprueba que responde (aquí: una dirección «caida» no responde).
      if (/caido|down/i.test(s.urlAdmin)) {
        throw new ErrorFuente("servidor_no_valido", { campo: "url", motivo: "unreachable" });
      }
      const nuevo: ServidorMcp = {
        id: `s-${slug}`,
        nombre,
        slug,
        origen: "platform",
        tipo: "approval-queue",
        transporte: "sse",
        estado: "online",
        categoria: s.categoria,
        conectado: true,
        version: 1,
        tokenEmitidoEn: null,
        tokenDiasRestantes: null,
        tokenValidoDias: 60,
        tokenAvisoDias: null,
        herramientas: null,
        ultimaComprobacion: reloj().toISOString(),
      };
      aplicarCaducidad(nuevo, {
        emitidoEn: s.tokenEmitidoEn ?? null,
        validoDias: s.tokenValidoDias,
        avisoDias: s.tokenAvisoDias,
      });
      servidores = [...servidores, nuevo];
      return structuredClone(nuevo);
    },

    async impactoEliminar(id) {
      await esperar();
      const s = requerir(id);
      // Simulación: el servidor de Instagram tiene 3 pendientes y 1 en cola; el caído no responde («no se sabe»).
      const responde = s.estado === "online";
      return {
        pendientes: responde ? (s.tipo === "approval-queue" ? 3 : 0) : null,
        enCola: responde ? (s.tipo === "approval-queue" ? 1 : 0) : null,
        tokensRevocados: [],
        tokensRecortados: [],
      };
    },

    async eliminar(id, confirmarNombre) {
      await esperar();
      const s = requerir(id);
      // Segunda confirmación: el nombre exacto (si no, no se borra nada).
      if (confirmarNombre.trim() !== s.nombre) {
        throw new ErrorFuente("validacion");
      }
      servidores = servidores.filter((x) => x.id !== id);
      const ahora = reloj().toISOString();
      for (const d of firmadas) if (d.servidorId === id && !d.revocadaEn) d.revocadaEn = ahora;
      return { tokensRevocados: 0, tokensRecortados: 0 };
    },

    async desconectar(id) {
      await esperar();
      const s = requerir(id);
      if (s.conectado) {
        s.conectado = false;
        s.version += 1;
      }
      return structuredClone(s);
    },

    async conectar(id) {
      await esperar();
      const s = requerir(id);
      if (s.conectado) return structuredClone(s);
      // Como el servidor real: antes de darlo por activo, comprueba que responde.
      if (s.estado === "offline") throw new ErrorFuente("servidor");
      s.conectado = true;
      s.version += 1;
      return structuredClone(s);
    },

    async herramientas(id) {
      await esperar();
      const s = requerir(id);
      // Un servidor desconectado no se consulta (ADR-031).
      if (!s.conectado) throw new ErrorFuente("estado");
      if (s.estado === "offline") return [];
      const politica = politicas.get(id) ?? null;
      return structuredClone(
        s.origen === "platform" ? HERRAMIENTAS_INSTAGRAM : HERRAMIENTAS_EJEMPLO,
      ).map((h) => ({ ...h, permitida: politica === null || politica.includes(h.nombre) }));
    },

    async politicaHerramientas(id) {
      await esperar();
      requerir(id);
      const p = politicas.get(id) ?? null;
      return p === null ? null : [...p];
    },

    async fijarPoliticaHerramientas(id, permitidas) {
      await esperar();
      requerir(id);
      if (permitidas !== null && permitidas.length > 100) throw new ErrorFuente("validacion");
      politicas.set(id, permitidas === null ? null : [...new Set(permitidas)]);
      return permitidas === null ? null : [...new Set(permitidas)];
    },

    async rotarCredenciales(id, s) {
      await esperar();
      const srv = requerir(id);
      if (s.clave.length === 0 || s.clave === "incorrecta") throw new ErrorFuente("clave");
      if (srv.origen !== "platform" || srv.tipo !== "approval-queue")
        throw new ErrorFuente("no_existe");
      if (s.tokenAdmin === undefined && s.tokenMcp === undefined)
        throw new ErrorFuente("validacion");
      if (
        (s.tokenAdmin ?? "x".repeat(32)).length < 32 ||
        (s.tokenMcp ?? "x".repeat(32)).length < 32
      )
        throw new ErrorFuente("validacion");
      // Como el servidor real: antes de guardar, comprueba los nuevos (aquí: uno con «rechazado» no vale).
      if (s.tokenAdmin && /rechazado/i.test(s.tokenAdmin))
        throw new ErrorFuente("servidor_no_valido", {
          campo: "admin_token",
          motivo: "token_rejected",
        });
      if (s.tokenMcp && /rechazado/i.test(s.tokenMcp))
        throw new ErrorFuente("servidor_no_valido", {
          campo: "mcp_token",
          motivo: "endpoint_token_rejected",
        });
      srv.version += 1;
      return structuredClone(srv);
    },

    async actividad(id, cursor) {
      await esperar();
      const s = requerir(id);
      if (!s.conectado && s.estado === "offline") throw new ErrorFuente("servidor");
      const todas = ACTIVIDAD_EJEMPLO;
      const desde = cursor ? Number(cursor) : 0;
      const pagina = todas.slice(desde, desde + 5);
      return {
        items: structuredClone(pagina),
        siguiente: desde + 5 < todas.length ? String(desde + 5) : null,
      };
    },

    async resumenCola(id) {
      await esperar();
      const s = requerir(id);
      if (s.tipo !== "approval-queue" && s.tipo !== "multipurpose")
        throw new ErrorFuente("no_existe");
      if (!s.conectado) throw new ErrorFuente("estado");
      // El multiuso no tiene papelera ni «próxima publicación» (el MCP no los ofrece).
      if (s.tipo === "multipurpose")
        return {
          pendientes: 2,
          enCola: 1,
          publicadas: 5,
          rechazadas: 1,
          conError: 0,
          papelera: 0,
          proximaPublicacion: null,
        };
      return {
        pendientes: 2,
        enCola: 3,
        publicadas: 14,
        rechazadas: 1,
        conError: 0,
        papelera: 1,
        proximaPublicacion: "2026-12-02T09:30:00.000Z",
      };
    },

    async comprobar(id) {
      await esperar();
      const s = requerir(id);
      if (!s.conectado) throw new ErrorFuente("estado");
      s.ultimaComprobacion = reloj().toISOString();
      if (s.estado === "offline") {
        const veces = (reintentos.get(id) ?? 0) + 1;
        reintentos.set(id, veces);
        // Simulación: el primer reintento sigue sin respuesta; el segundo reconecta.
        if (veces >= 2) {
          s.estado = "online";
          s.caidoDesde = null;
          s.herramientas = HERRAMIENTAS_EJEMPLO.length;
        }
      }
      return structuredClone(s);
    },

    async revisarCambios(id) {
      await esperar();
      const s = requerir(id);
      if (s.origen !== "external") throw new ErrorFuente("no_existe");
      if (!s.conectado) throw new ErrorFuente("estado");
      return {
        requiere: s.requiereReconfirmacion === true,
        host: s.declaracion?.host ?? "mcp.notas-ejemplo.com",
        url: `https://${s.declaracion?.host ?? "mcp.notas-ejemplo.com"}/mcp`,
        herramientas: s.herramientas ?? 0,
        // Datos de ejemplo: una nueva, una quitada y una con otra descripción.
        anadidas: s.requiereReconfirmacion ? ["exportar_todo"] : [],
        quitadas: s.requiereReconfirmacion ? ["buscar"] : [],
        modificadas: s.requiereReconfirmacion ? ["leer_nota"] : [],
      };
    },

    async listarExternosDePlataforma() {
      await esperar();
      const propios: ExternoDePlataforma[] = servidores
        .filter((x) => x.origen === "external")
        .map((x) => ({
          id: x.id,
          nombre: x.nombre,
          slug: x.slug,
          host: x.declaracion?.host ?? "",
          propietarioCorreo: "titular@ejemplo.com",
          conectado: x.conectado,
          estado: x.estado,
          herramientas: x.herramientas,
          requiereReconfirmacion: x.requiereReconfirmacion === true,
          desactivadoPorTitular: x.desactivadoPorTitular === true,
          hostBloqueado: x.hostBloqueado === true,
          creadoEn: x.declaracion?.aceptadaEn ?? iso(t0),
        }));
      return structuredClone([...propios, ...externosAjenos]);
    },

    async desactivarExterno(id, desactivar) {
      await esperar();
      const propio = servidores.find((x) => x.id === id && x.origen === "external");
      const ajeno = externosAjenos.find((x) => x.id === id);
      if (!propio && !ajeno) throw new ErrorFuente("no_existe");
      if (propio) propio.desactivadoPorTitular = desactivar;
      if (ajeno) ajeno.desactivadoPorTitular = desactivar;
    },

    async listarHostsBloqueados() {
      await esperar();
      return structuredClone(hostsBloqueados);
    },

    async bloquearHost(host, motivo) {
      await esperar();
      const h = host.trim().toLowerCase().replace(/\.$/, "");
      if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(h)) {
        throw new ErrorFuente("validacion");
      }
      if (hostsBloqueados.some((b) => b.host === h)) throw new ErrorFuente("estado");
      const nuevo = { host: h, motivo: motivo ?? "", creadoEn: reloj().toISOString() };
      hostsBloqueados = [...hostsBloqueados, nuevo];
      reaplicarBloqueos();
      return structuredClone(nuevo);
    },

    async desbloquearHost(host) {
      await esperar();
      if (!hostsBloqueados.some((b) => b.host === host)) throw new ErrorFuente("no_existe");
      hostsBloqueados = hostsBloqueados.filter((b) => b.host !== host);
      reaplicarBloqueos();
    },

    async declaraciones() {
      await esperar();
      return structuredClone([...firmadas].reverse());
    },

    async exportarDeclaraciones() {
      await esperar();
      return {
        exported_at: reloj().toISOString(),
        chain_ok: true,
        declarations: structuredClone(firmadas),
      };
    },

    async reconfirmar(id, solicitud) {
      await esperar();
      const s = requerir(id);
      if (s.origen !== "external") throw new ErrorFuente("no_existe");
      if (!solicitud.clave || solicitud.clave === "incorrecta") throw new ErrorFuente("clave");
      if (!s.requiereReconfirmacion) throw new ErrorFuente("estado");
      s.requiereReconfirmacion = false;
      s.version += 1;
      s.declaracion = {
        aceptadaEn: reloj().toISOString(),
        host: s.declaracion?.host ?? "mcp.notas-ejemplo.com",
        version: VERSION_DECLARACION,
      };
      firmar(s, "reconfirmacion", s.declaracion.aceptadaEn);
      return structuredClone(s);
    },

    async anadir(solicitud) {
      await esperar();
      const nombre = solicitud.nombre.trim();
      if (nombre === "" || nombre.length > 80 || solicitud.token.trim() === "") {
        throw new ErrorFuente("validacion", {
          problemas: [{ campo: "texto", mensaje: "Nombre y token obligatorios" }],
        });
      }
      // Sin declaración de confianza (casilla + contraseña) NO se guarda un servidor externo.
      if (
        !solicitud.confianza.aceptada ||
        solicitud.confianza.clave.length === 0 ||
        solicitud.confianza.clave === "incorrecta"
      ) {
        throw new ErrorFuente("confianza");
      }
      // Protección anti-SSRF (simulada): solo HTTPS a dominios públicos.
      if (!urlServidorPermitida(solicitud.url)) throw new ErrorFuente("url_no_permitida");

      // Un «slug» único: si ya existe, se le añade un número.
      let slug = slugDe(nombre);
      let n = 2;
      while (servidores.some((s) => s.slug === slug)) slug = `${slugDe(nombre)}-${n++}`;

      const ahora = reloj().toISOString();
      const nuevo: ServidorMcp = {
        id: `s-${slug}`,
        nombre,
        slug,
        origen: "external",
        tipo: "generic",
        transporte: "streamable-http",
        estado: "online",
        categoria: "otros",
        conectado: true,
        version: 1,
        herramientas: HERRAMIENTAS_EJEMPLO.length,
        ultimaComprobacion: ahora,
        declaracion: {
          aceptadaEn: ahora,
          host: dominioDe(solicitud.url),
          version: VERSION_DECLARACION,
        },
      };
      servidores = [...servidores, nuevo];
      firmar(nuevo, "alta", ahora);
      return structuredClone(nuevo);
    },
  };
}
