/**
 * BUZÓN DE AVISOS (BE-9, ADR-032) — la lógica pura, sin pantalla.
 *
 * Idea en una frase: en vez de franjas amarillas que ocupan la pantalla de trabajo, hay una CAMPANA arriba a la
 * derecha. Cada «cosa que conviene saber» es un AVISO, y la campana cuenta los que no has visto.
 *
 * Reglas (las de ADR-032):
 *   - Un aviso por CONDICIÓN, nunca duplicado: «2FA sin activar» es un solo aviso (su `clave` es única).
 *   - Se RESUELVE SOLO cuando deja de cumplirse (activas el 2FA → el aviso desaparece).
 *   - Abrir la campana lo marca como VISTO (el número y el destello paran), pero el aviso sigue ahí hasta
 *     resolverse o hasta que lo DESCARTES.
 *
 * Versión 1 (esta): los avisos se DEDUCEN en el navegador de datos que la interfaz ya tiene (cuenta, token de
 * Instagram, estado de los servidores), y lo visto/descartado se recuerda en este navegador. La versión 2
 * (backend) los guardará en una tabla `avisos` y los emitirá en tiempo real; esta misma lista de tipos servirá.
 *
 * Este archivo no usa React: así se puede probar fácilmente y es lo que más adelante hará también el servidor.
 */
import type { ClaveTexto } from "@/i18n/es";
import type { AvisosBandeja, SeccionServidores } from "@/datos/tipos";

/** Importancia: `critical` es la única que más adelante podrá ser franja (ADR-032); aquí solo cambia el color. */
export type SeveridadAviso = "info" | "warn" | "critical";

/** De dónde sale cada aviso: sirve para saber CUÁNDO una condición «ya no se cumple» y limpiar lo recordado. */
export type OrigenAviso = "cuenta" | "token" | "servidor";

export interface Aviso {
  /** Identificador único de la condición (p. ej. `dos_factores`, `token_caducidad`, `servidor_offline:s-1`). */
  clave: string;
  origen: OrigenAviso;
  severidad: SeveridadAviso;
  /** Texto del diccionario (con `<b>` para negritas) y sus variables: se traduce al pintar, no antes. */
  texto: ClaveTexto;
  variables?: Record<string, string | number>;
  /** Botón de acción del aviso («Activar ahora»…): a dónde lleva y con qué texto. */
  accion?: { ruta: string; texto: ClaveTexto };
}

/** Días antes de la caducidad del token de Instagram a partir de los cuales se avisa (y cuándo es urgente). */
export const AVISO_TOKEN_DIAS = 14;
export const AVISO_TOKEN_URGENTE_DIAS = 3;

/** Lo que hace falta saber para deducir los avisos. `null` = «todavía no lo sé» (no se avisa de lo desconocido). */
export interface EntradaAvisos {
  dosFactores: boolean | null;
  bandeja: AvisosBandeja | null;
  secciones: SeccionServidores[] | null;
}

/** Convierte lo que sabemos en la lista de avisos activos. Función pura: mismas entradas, mismos avisos. */
export function derivarAvisos(e: EntradaAvisos): Aviso[] {
  const lista: Aviso[] = [];

  // 1. Verificación en dos pasos sin activar (recomendación; no bloquea nada).
  if (e.dosFactores === false) {
    lista.push({
      clave: "dos_factores",
      origen: "cuenta",
      severidad: "warn",
      texto: "rec2fa",
      accion: { ruta: "/settings/account", texto: "rec2faLink" },
    });
  }

  // 2. Token de Instagram: sin fecha anotada, caducado o a punto de caducar.
  if (e.bandeja?.tokenSinFecha) {
    lista.push({
      clave: "token_sin_fecha",
      origen: "token",
      severidad: "warn",
      texto: "tokenNoDate",
    });
  }
  const dias = e.bandeja?.tokenCaducaEnDias;
  if (dias != null && dias <= AVISO_TOKEN_DIAS) {
    lista.push({
      clave: "token_caducidad",
      origen: "token",
      // Con ≤ 3 días (o ya caducado) es urgente: se pinta en rojo.
      severidad: dias <= AVISO_TOKEN_URGENTE_DIAS ? "critical" : "warn",
      texto: dias === 0 ? "tokenExpired" : "tokenAlertN",
      variables: { n: dias },
    });
  }

  // 3. Servidor conectado que no responde.
  for (const seccion of e.secciones ?? []) {
    for (const s of seccion.servidores) {
      if (s.estado === "offline") {
        lista.push({
          clave: `servidor_offline:${s.id}`,
          origen: "servidor",
          severidad: "warn",
          texto: "avServerOffline",
          variables: { nombre: s.nombre },
          accion: { ruta: `/servers/${s.id}`, texto: "avServerOpen" },
        });
      }
    }
  }
  return lista;
}

/** Lo que se recuerda en este navegador sobre los avisos. */
export interface EstadoAvisos {
  /** Claves ya vistas (abriste la campana con ellas dentro). */
  vistos: string[];
  /** Claves descartadas por la persona (no vuelven mientras la condición siga activa). */
  descartados: string[];
}

export const AVISOS_VACIOS: EstadoAvisos = { vistos: [], descartados: [] };

/**
 * Quita de lo recordado las claves cuyo origen YA se ha consultado y que ya no están activas: la condición se
 * resolvió, así que si vuelve a ocurrir debe volver a avisar como nuevo. Si el origen aún no se ha consultado
 * no se toca nada (sería borrar por no saber).
 */
export function podarEstado(
  estado: EstadoAvisos,
  activos: Aviso[],
  consultados: Set<OrigenAviso>,
): EstadoAvisos {
  const activas = new Set(activos.map((a) => a.clave));
  const origenDe = (clave: string): OrigenAviso =>
    clave === "dos_factores" ? "cuenta" : clave.startsWith("token") ? "token" : "servidor";
  const conservar = (clave: string) => activas.has(clave) || !consultados.has(origenDe(clave));
  return {
    vistos: estado.vistos.filter(conservar),
    descartados: estado.descartados.filter(conservar),
  };
}

/** Los avisos que se muestran (los descartados no) y cuántos quedan sin ver. */
export function visibles(activos: Aviso[], estado: EstadoAvisos): Aviso[] {
  return activos.filter((a) => !estado.descartados.includes(a.clave));
}
export function contarSinVer(activos: Aviso[], estado: EstadoAvisos): number {
  return visibles(activos, estado).filter((a) => !estado.vistos.includes(a.clave)).length;
}

/** Lectura/escritura tolerante del almacenamiento del navegador (puede estar bloqueado o traer basura). */
export const CLAVE_AVISOS = "jah-avisos";
export function leerEstadoAvisos(): EstadoAvisos {
  try {
    const bruto = JSON.parse(
      window.localStorage.getItem(CLAVE_AVISOS) ?? "null",
    ) as Partial<EstadoAvisos> | null;
    const lista = (x: unknown) =>
      Array.isArray(x) ? x.filter((c): c is string => typeof c === "string") : [];
    return { vistos: lista(bruto?.vistos), descartados: lista(bruto?.descartados) };
  } catch {
    return AVISOS_VACIOS;
  }
}
export function guardarEstadoAvisos(estado: EstadoAvisos): void {
  try {
    window.localStorage.setItem(CLAVE_AVISOS, JSON.stringify(estado));
  } catch {
    /* sin almacenamiento: el buzón funciona igual, solo que no recuerda entre visitas */
  }
}
