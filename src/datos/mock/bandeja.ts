/**
 * SAMPLE approval inbox (mock): simulates the Instagram MCP server in memory
 * with the same rules: states, a version per change (If-Match), validation on editing,
 * the "publish_at_too_soon" rule on approving, edit history and real-time notices.
 * The initial data are those of the mockup, with dates relative to "now" so they are always valid.
 */
import { pausaGeneralActual } from "@/lib/pausaGeneral";
import { ErrorFuente } from "../errores";
import type { FuenteBandeja } from "../fuente";
import type { CambiosPublicacion, ComprobacionMedio, EventoBandeja, Publicacion } from "../tipos";
import { MAX_MOTIVO, MIN_MINUTOS, validarCambios } from "@/lib/reglasPublicacion";
import { LATENCIA_MS } from "./datosDemo";

/** Name of the sample server (the only one in the mock). */
const SERVIDOR = "Instagram RecuperaFit";
/** Identifier of that server in the sample server data (`mock/servidores.ts`). */
const SERVIDOR_ID = "s-instagram";

/** Person performing the actions in the mock (on the real server the session defines it). */
const ACTOR = "Titular";

const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

/** Sample "correct" file inspection (the one the real MCP would do). */
function comprobacionOk(
  medidas: Record<string, string | number>,
  avisos: { codigo: string; mensaje: string }[] = [],
  sinVerificar: string[] = [],
): ComprobacionMedio {
  return {
    ok: true,
    problemas: [],
    avisos,
    medidas,
    sinVerificar,
    comprobadoEn: new Date().toISOString(),
  };
}

export interface OpcionesBandejaMock {
  /** Artificial pause per operation (ms). With 0 tests are instantaneous. */
  latenciaMs?: number;
  /** Injectable clock for tests. */
  ahora?: () => Date;
}

/** Creates a NEW sample inbox with its own state (each test uses its own). */
export function crearFuenteBandejaMock(opciones: OpcionesBandejaMock = {}): FuenteBandeja {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  const iso = (ms: number) => new Date(ms).toISOString();

  const t0 = reloj().getTime();
  /** Initial data (those of the mockup). */
  let publicaciones: Publicacion[] = [
    {
      id: "j-8f2a",
      estado: "pending_approval",
      version: 1,
      creadaEn: iso(t0 - 2 * HORA),
      actualizadaEn: iso(t0 - 2 * HORA),
      publicarEn: iso(t0 + 4 * DIA),
      creadaPor: "agent",
      servidor: SERVIDOR,
      servidorId: SERVIDOR_ID,
      medio: { tipo: "IMAGE", url: "https://cdn.ejemplo.com/media/j-8f2a.jpg" },
      comprobacionMedio: comprobacionOk({ width: 1080, height: 1350, aspect: 0.8, size_mb: 1.2 }),
      texto:
        "3 ejercicios para recuperar la movilidad de hombro después de una lesión 💪\n\nGuarda este post y compártelo con quien lo necesite.\n\n#recuperacion #fisioterapia #movilidad #hombro #fitness",
      textoAlt: "Persona realizando un ejercicio de movilidad de hombro con banda elástica",
      ediciones: [],
      muestraColor: 0,
    },
    {
      id: "j-7c11",
      estado: "pending_approval",
      version: 1,
      creadaEn: iso(t0 - 3 * HORA),
      actualizadaEn: iso(t0 - 3 * HORA),
      publicarEn: iso(t0 + 5 * DIA),
      creadaPor: "agent",
      servidor: SERVIDOR,
      servidorId: SERVIDOR_ID,
      medio: { tipo: "REELS", url: "https://cdn.ejemplo.com/media/j-7c11.mp4" },
      enFeed: true,
      comprobacionMedio: comprobacionOk(
        {
          width: 1080,
          height: 1920,
          duration_s: 12.4,
          fps: 30,
          size_mb: 14.8,
          video_codec: "avc1",
        },
        [],
        ["GOP cerrado", "exploración progresiva", "submuestreo 4:2:0"],
      ),
      texto:
        "Rutina de 5 minutos para activar el core antes de entrenar.\n\n#core #calentamiento #entrenamiento",
      ediciones: [],
      muestraColor: 1,
    },
    {
      id: "j-5b90",
      estado: "pending_approval",
      version: 2,
      creadaEn: iso(t0 - 17 * HORA),
      actualizadaEn: iso(t0 - 16 * HORA),
      publicarEn: iso(t0 + 6 * DIA),
      creadaPor: "agent",
      servidor: SERVIDOR,
      servidorId: SERVIDOR_ID,
      medio: { tipo: "IMAGE", url: "https://cdn.ejemplo.com/media/j-5b90.jpg" },
      texto:
        "Descanso activo: por qué es tan importante para tu recuperación.\n\n#descanso #recuperacion #salud",
      textoAlt: "Infografía sobre descanso activo",
      ediciones: [
        {
          cuando: iso(t0 - 16 * HORA),
          quien: ACTOR,
          campo: "texto",
          de: "Descanso activo: por qué importa.",
          a: "Descanso activo: por qué es tan importante para tu recuperación.\n\n#descanso #recuperacion #salud",
        },
      ],
      muestraColor: 2,
    },
    {
      id: "j-3a77",
      estado: "pending",
      version: 3,
      creadaEn: iso(t0 - 26 * HORA),
      actualizadaEn: iso(t0 - 25 * HORA),
      publicarEn: iso(t0 + 20 * HORA),
      creadaPor: "agent",
      servidor: SERVIDOR,
      servidorId: SERVIDOR_ID,
      medio: { tipo: "IMAGE", url: "https://cdn.ejemplo.com/media/j-3a77.jpg" },
      texto:
        "Estiramientos de cadera para trabajadores de oficina.\n\n#oficina #estiramientos #cadera",
      textoAlt: "Estiramiento de cadera",
      aprobadaPor: ACTOR,
      ediciones: [],
      muestraColor: 3,
    },
    {
      id: "j-1d04",
      estado: "published",
      version: 3,
      creadaEn: iso(t0 - 3 * DIA),
      actualizadaEn: iso(t0 - 4 * DIA + HORA),
      publicarEn: iso(t0 - 4 * DIA),
      creadaPor: "agent",
      servidor: SERVIDOR,
      servidorId: SERVIDOR_ID,
      medio: { tipo: "IMAGE", url: "https://cdn.ejemplo.com/media/j-1d04.jpg" },
      texto: "Mitos sobre el dolor lumbar que debes olvidar.\n\n#lumbar #espalda",
      aprobadaPor: ACTOR,
      ediciones: [],
      muestraColor: 4,
    },
    {
      id: "j-0c52",
      estado: "rejected",
      version: 2,
      creadaEn: iso(t0 - 4 * DIA),
      actualizadaEn: iso(t0 - 4 * DIA + HORA),
      publicarEn: iso(t0 - 5 * DIA),
      creadaPor: "agent",
      servidor: SERVIDOR,
      servidorId: SERVIDOR_ID,
      medio: { tipo: "STORIES", url: "https://cdn.ejemplo.com/media/j-0c52.jpg" },
      rechazadaPor: ACTOR,
      rechazoMotivo: "La imagen no cumple la guía de marca: falta el logotipo.",
      ediciones: [],
      muestraColor: 0,
    },
    {
      id: "j-0b33",
      estado: "failed",
      version: 3,
      creadaEn: iso(t0 - 5 * DIA),
      actualizadaEn: iso(t0 - 6 * DIA + HORA),
      publicarEn: iso(t0 - 6 * DIA),
      creadaPor: "agent",
      servidor: SERVIDOR,
      servidorId: SERVIDOR_ID,
      medio: { tipo: "REELS", url: "https://cdn.ejemplo.com/media/j-0b33.mp4" },
      texto: "Reel de prueba",
      aprobadaPor: ACTOR,
      error: "Meta rechazó el vídeo: formato no admitido.",
      ediciones: [],
      muestraColor: 1,
    },
  ];

  const oyentes = new Set<(evento: EventoBandeja) => void>();
  /** Notifies subscribers with a copy of the publication. */
  const emitir = (tipo: EventoBandeja["tipo"], publicacion: Publicacion) => {
    const copia = structuredClone(publicacion);
    for (const oyente of oyentes) oyente({ tipo, publicacion: copia });
  };

  /** Finds a publication or throws "no_existe". */
  const requerir = (id: string): Publicacion => {
    const p = publicaciones.find((x) => x.id === id);
    if (!p) throw new ErrorFuente("no_existe");
    return p;
  };
  /** Like "require", but also requires it NOT to be in the trash (what is in the trash is neither edited nor approved). */
  const requerirActiva = (id: string): Publicacion => {
    const p = requerir(id);
    if (p.enPapelera) throw new ErrorFuente("estado");
    return p;
  };
  /** Checks the version the person saw (optimistic concurrency). */
  const versionOk = (p: Publicacion, version: number) => {
    if (p.version !== version) throw new ErrorFuente("version", { versionActual: p.version });
  };
  /** Marks a change: raises the version and the update date. */
  const tocar = (p: Publicacion) => {
    p.version += 1;
    p.actualizadaEn = reloj().toISOString();
  };

  return {
    // The sample inbox has a single server: choosing another changes nothing (it exists because of the contract).
    usarServidor() {},
    async listar() {
      await esperar();
      return structuredClone(
        [...publicaciones].sort((a, b) => Date.parse(b.creadaEn) - Date.parse(a.creadaEn)),
      );
    },

    async obtener(id) {
      await esperar();
      return structuredClone(requerir(id));
    },

    async editar(id, version, cambios: CambiosPublicacion) {
      await esperar();
      const p = requerirActiva(id);
      versionOk(p, version);
      if (p.estado !== "pending_approval") throw new ErrorFuente("estado");
      const problemas = validarCambios(p.medio.tipo, cambios, reloj());
      if (problemas.length > 0) throw new ErrorFuente("validacion", { problemas });

      const ahora = reloj().toISOString();
      let hubo = false;
      const registrar = (
        campo: "texto" | "textoAlt" | "publicarEn",
        de: string | null,
        a: string | null,
      ) => {
        p.ediciones.push({ cuando: ahora, quien: ACTOR, campo, de, a });
        hubo = true;
      };
      if (cambios.texto !== undefined) {
        const a = cambios.texto === "" ? null : cambios.texto;
        if ((p.texto ?? null) !== a) {
          registrar("texto", p.texto ?? null, a);
          if (a === null) delete p.texto;
          else p.texto = a;
        }
      }
      if (cambios.textoAlt !== undefined) {
        const a = cambios.textoAlt === "" ? null : cambios.textoAlt;
        if ((p.textoAlt ?? null) !== a) {
          registrar("textoAlt", p.textoAlt ?? null, a);
          if (a === null) delete p.textoAlt;
          else p.textoAlt = a;
        }
      }
      if (cambios.publicarEn !== undefined && cambios.publicarEn !== p.publicarEn) {
        registrar("publicarEn", p.publicarEn, cambios.publicarEn);
        p.publicarEn = cambios.publicarEn;
      }
      if (hubo) {
        tocar(p);
        emitir("job.updated", p);
      }
      return structuredClone(p);
    },

    async aprobar(id, version, { ahora }) {
      await esperar();
      // General pause: like the real server, nothing is approved while it is active.
      if (pausaGeneralActual().activa) throw new ErrorFuente("pausa_general");
      const p = requerirActiva(id);
      if (p.estado !== "pending_approval") throw new ErrorFuente("estado");
      versionOk(p, version);
      // Like the real MCP: on approving it looks at the file again and, if it no longer complies, does not approve.
      if (p.comprobacionMedio && !p.comprobacionMedio.ok)
        throw new ErrorFuente("medio_no_aceptado");
      if (ahora) p.publicarEn = reloj().toISOString();
      else if (Date.parse(p.publicarEn) < reloj().getTime() + MIN_MINUTOS * MIN)
        throw new ErrorFuente("fecha_proxima");
      p.estado = "pending";
      p.aprobadaPor = ACTOR;
      tocar(p);
      emitir("job.status_changed", p);
      // With "publish now", the server's scheduler publishes it on the next cycle (~15 s).
      if (ahora) {
        setTimeout(() => {
          if (p.estado === "pending" && !p.enPapelera) {
            p.estado = "published";
            tocar(p);
            emitir("job.status_changed", p);
          }
        }, 1800);
      }
      return structuredClone(p);
    },

    async deshacerAprobacion(id, version) {
      await esperar();
      const p = requerirActiva(id);
      // Only possible while still queued: "processing", published, failed, etc. → state error.
      if (p.estado !== "pending") throw new ErrorFuente("estado");
      versionOk(p, version);
      p.estado = "pending_approval";
      delete p.aprobadaPor; // the previous approval stops being valid
      tocar(p);
      emitir("job.status_changed", p);
      return structuredClone(p);
    },

    async reabrir(id, version) {
      await esperar();
      const p = requerirActiva(id);
      // Only what was rejected is reopened (and outside the trash: `requerirActiva` already checks that).
      if (p.estado !== "rejected") throw new ErrorFuente("estado");
      versionOk(p, version);
      p.estado = "pending_approval";
      delete p.rechazadaPor; // the previous rejection stops being valid
      delete p.rechazoMotivo;
      tocar(p);
      emitir("job.status_changed", p);
      return structuredClone(p);
    },

    async reintentar(id, version) {
      await esperar();
      const p = requerirActiva(id);
      // Only what failed is retried (and outside the trash: `requerirActiva` already checks that).
      if (p.estado !== "failed") throw new ErrorFuente("estado");
      versionOk(p, version);
      p.estado = "pending_approval";
      delete p.error; // the previous failure stops being valid
      tocar(p);
      emitir("job.status_changed", p);
      return structuredClone(p);
    },

    async rechazar(id, version, motivo) {
      await esperar();
      const p = requerirActiva(id);
      if (p.estado !== "pending_approval") throw new ErrorFuente("estado");
      versionOk(p, version);
      const limpio = motivo.trim();
      if (limpio === "" || limpio.length > MAX_MOTIVO) {
        throw new ErrorFuente("validacion", {
          problemas: [{ campo: "texto", mensaje: "Motivo obligatorio (máx. 500)" }],
        });
      }
      p.estado = "rejected";
      p.rechazadaPor = ACTOR;
      p.rechazoMotivo = limpio;
      tocar(p);
      emitir("job.status_changed", p);
      return structuredClone(p);
    },

    async enviarAPapelera(id, version) {
      await esperar();
      const p = requerirActiva(id);
      versionOk(p, version);
      // Once it is being published it can no longer be withdrawn.
      if (p.estado === "processing") throw new ErrorFuente("estado");
      p.enPapelera = { desde: reloj().toISOString(), estadoAnterior: p.estado };
      tocar(p);
      emitir("job.updated", p);
      return structuredClone(p);
    },

    async restaurar(id, version) {
      await esperar();
      const p = requerir(id);
      if (!p.enPapelera) throw new ErrorFuente("estado");
      versionOk(p, version);
      // What was queued goes back to "pending approval": it must be approved again.
      if (p.enPapelera.estadoAnterior === "pending") {
        p.estado = "pending_approval";
        delete p.aprobadaPor;
      }
      delete p.enPapelera;
      tocar(p);
      emitir("job.updated", p);
      return structuredClone(p);
    },

    async eliminarDefinitivamente(id, version) {
      await esperar();
      const p = requerir(id);
      if (!p.enPapelera) throw new ErrorFuente("estado");
      versionOk(p, version);
      publicaciones.splice(publicaciones.indexOf(p), 1);
      emitir("job.deleted", p);
    },

    async vaciarPapelera() {
      await esperar();
      const enPapelera = publicaciones.filter((p) => p.enPapelera);
      for (const p of enPapelera) {
        publicaciones.splice(publicaciones.indexOf(p), 1);
        emitir("job.deleted", p);
      }
      return enPapelera.length;
    },

    async avisos() {
      await esperar();
      return { tokenCaducaEnDias: 9, tokenSinFecha: false };
    },

    suscribir(oyente) {
      oyentes.add(oyente);
      return () => oyentes.delete(oyente);
    },

    demo: {
      simularCambioAjeno(id) {
        const p = publicaciones.find((x) => x.id === id);
        if (!p || p.estado !== "pending_approval") return;
        const ahora = reloj().toISOString();
        const nuevo = `${p.texto ?? ""}\n\n(añadido por otra persona)`;
        p.ediciones.push({
          cuando: ahora,
          quien: "Otra persona",
          campo: "texto",
          de: p.texto ?? null,
          a: nuevo,
        });
        p.texto = nuevo;
        tocar(p);
        emitir("job.updated", p);
      },
      simularNuevaPropuesta() {
        const ahora = reloj().getTime();
        const n = publicaciones.length + 1;
        const nueva: Publicacion = {
          id: `j-${Math.random().toString(16).slice(2, 6)}`,
          estado: "pending_approval",
          version: 1,
          creadaEn: iso(ahora),
          actualizadaEn: iso(ahora),
          publicarEn: iso(ahora + 3 * DIA),
          creadaPor: "agent",
          servidor: SERVIDOR,
          servidorId: SERVIDOR_ID,
          medio: { tipo: "IMAGE", url: `https://cdn.ejemplo.com/media/nueva-${n}.jpg` },
          comprobacionMedio: comprobacionOk({
            width: 1080,
            height: 1350,
            aspect: 0.8,
            size_mb: 0.9,
          }),
          texto: `Propuesta nueva del agente nº ${n} #ejemplo`,
          textoAlt: "Imagen de ejemplo",
          ediciones: [],
          muestraColor: n % 5,
        };
        publicaciones = [nueva, ...publicaciones];
        emitir("job.created", nueva);
      },
    },
  };
}
