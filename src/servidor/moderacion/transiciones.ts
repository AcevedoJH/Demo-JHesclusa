/**
 * Motor de transiciones de la moderación manual (doc 11 §5.4 y §12; BE-16 b3).
 *
 * Es una FUNCIÓN PURA: recibe el estado actual de la cuenta y la medida que quiere aplicar el titular, y responde
 * «se puede y la cuenta queda así» o «no se puede, y este es el motivo». No toca la base de datos, no usa HTTP ni
 * lee el reloj (la hora se le da): así sus reglas se prueban una a una, sin montar nada, y la parte con efectos
 * (b4) solo tiene que llamar aquí y guardar el resultado.
 *
 * El diagrama de estados (una cuenta siempre está en UNO de los tres):
 *
 *     ┌──────────── reactivate (con o sin aviso) ───────────┐
 *     ▼                                                      │
 *   active ──── suspend ────► suspended ──── block ────► blocked ──── delete ────► (borrada)
 *     │                          ▲  │                       │
 *     └── block (SOLO crítica) ──┼──┼───────────────────────┘
 *                                │  └── reactivate (reclamación estimada) ──► active
 *
 * Reglas que hay detrás (aprobadas por el titular, doc 11 §12 y la maqueta):
 *  - La suspensión es INDEFINIDA: no hay plazo automático, solo se levanta con «reactivar».
 *  - Solo se bloquea una cuenta ya suspendida y revisada, salvo infracción CRÍTICA (salto directo).
 *  - Solo se borra una cuenta ya bloqueada.
 *  - Los avisos van de 0 a 3 y cada uno caduca a los 12 meses del último. El tercer aviso bloquea: con 2 avisos
 *    vigentes no se puede «reactivar con aviso» (sería el tercero); hay que bloquear.
 *  - El titular no se toca a sí mismo ni nadie toca al titular.
 */

export type Estado = "active" | "suspended" | "blocked";
export type TipoMedida = "suspend" | "reactivate" | "block" | "delete";
export type Gravedad = "critical" | "grave" | "light";

/** Las 9 categorías de la plantilla de motivos (doc 11 §12.1) con su gravedad. Fuente única de verdad. */
export const CATEGORIAS = {
  security: "critical",
  illegal: "critical",
  fraud: "critical",
  // Crear otra cuenta para eludir una suspensión o un bloqueo: crítica porque permite saltar directo al bloqueo.
  evasion: "critical",
  third_data: "grave",
  minor: "grave",
  other: "grave",
  spam: "light",
  misuse: "light",
} as const satisfies Record<string, Gravedad>;
export type Categoria = keyof typeof CATEGORIAS;

export const esCategoria = (x: unknown): x is Categoria =>
  typeof x === "string" && Object.hasOwn(CATEGORIAS, x);

/** Mínimo y máximo de la explicación que verá la persona (la maqueta pide ≥ 20 para que no sea un «por spam»). */
export const EXPLICACION_MIN = 20;
export const EXPLICACION_MAX = 1500;
export const NOTA_MAX = 300;
/** Cada aviso caduca a los 12 meses del último (doc 11 §5.4). */
export const MESES_CADUCIDAD_AVISO = 12;
export const MAX_AVISOS = 3;

/** Lo que el titular quiere hacer (ya sacado del cuerpo de la petición). */
export type Medida =
  | { tipo: "suspend"; categoria: string; explicacion: string; nota?: string }
  | { tipo: "block"; categoria: string; explicacion: string; nota?: string }
  | { tipo: "reactivate"; resultado: "clear" | "warn"; explicacion: string; nota?: string }
  | { tipo: "delete"; categoria: string; nota?: string };

/** Cómo está la cuenta sobre la que se actúa. */
export interface CuentaActual {
  rol: string;
  estado: Estado;
  avisosN: number;
  ultimoAvisoEn: Date | null;
  /** Desde cuándo está suspendida o bloqueada (`null` si está activa). */
  suspendidoEn: Date | null;
  /** ¿Es la propia cuenta de quien decide? (el titular no se modera a sí mismo). */
  esUnoMismo: boolean;
}

/**
 * Por qué se rechaza. `estado` es el código HTTP que usará b4:
 *  - 403: no está permitido nunca (sobre uno mismo o sobre el titular);
 *  - 409: la cuenta no está en un estado que lo permita (conflicto con el estado actual);
 *  - 422: los datos de la petición no valen (categoría, explicación…).
 */
export interface Rechazo {
  ok: false;
  estado: 403 | 409 | 422;
  codigo:
    | "cannot_act_on_self"
    | "owner_immutable"
    | "invalid_transition"
    | "block_requires_suspension"
    | "third_warning_blocks"
    | "validation_failed";
  /** Campos con error (solo en 422). */
  errores?: { field: string; code: string }[];
}

/** Cómo queda la cuenta si se aplica la medida. `null` en `estado` = la cuenta se borra. */
export interface Aplicada {
  ok: true;
  estadoAnterior: Estado;
  /** `null` si la medida es borrar (la cuenta deja de existir). */
  estadoNuevo: Estado | null;
  /** Columna `suspendido_en`: fecha al suspender; se conserva al bloquear; `null` al reactivar. */
  suspendidoEn: Date | null;
  avisosN: number;
  ultimoAvisoEn: Date | null;
  categoria: Categoria | null;
}

export type Decision = Aplicada | Rechazo;

const rechazo = (
  estado: Rechazo["estado"],
  codigo: Rechazo["codigo"],
  errores?: Rechazo["errores"],
): Rechazo => ({ ok: false, estado, codigo, ...(errores ? { errores } : {}) });

/**
 * Avisos que cuentan HOY: los guardados, o 0 si el último ya cumplió 12 meses.
 * (Se calcula al decidir, sin tarea programada: no hay que acordarse de «caducar» nada.)
 */
export function avisosVigentes(avisosN: number, ultimoAvisoEn: Date | null, ahora: Date): number {
  if (avisosN <= 0 || !ultimoAvisoEn) return 0;
  const caduca = new Date(ultimoAvisoEn);
  caduca.setUTCMonth(caduca.getUTCMonth() + MESES_CADUCIDAD_AVISO);
  return ahora >= caduca ? 0 : Math.min(avisosN, MAX_AVISOS);
}

/** Comprueba los DATOS de la medida (formato), sin mirar el estado de la cuenta. Devuelve los campos con error. */
function erroresDeDatos(m: Medida): { field: string; code: string }[] {
  const errores: { field: string; code: string }[] = [];
  if (m.tipo !== "reactivate" && !esCategoria(m.categoria))
    errores.push({ field: "category", code: "invalid_category" });
  if (m.tipo !== "delete") {
    const largo = m.explicacion.trim().length;
    if (largo < EXPLICACION_MIN) errores.push({ field: "explanation", code: "too_short" });
    else if (largo > EXPLICACION_MAX) errores.push({ field: "explanation", code: "too_long" });
  }
  if (m.nota !== undefined && m.nota.length > NOTA_MAX)
    errores.push({ field: "internal_note", code: "too_long" });
  return errores;
}

/**
 * La función central: ¿se puede aplicar `medida` a `cuenta` ahora y cómo queda?
 * El orden de las comprobaciones importa: primero lo que NUNCA se permite (403), luego los datos (422) y por último
 * el estado (409). Así el titular siempre ve el motivo más importante primero.
 */
export function decidir(cuenta: CuentaActual, medida: Medida, ahora: Date): Decision {
  if (cuenta.esUnoMismo) return rechazo(403, "cannot_act_on_self");
  if (cuenta.rol === "owner") return rechazo(403, "owner_immutable");

  const errores = erroresDeDatos(medida);
  if (errores.length > 0) return rechazo(422, "validation_failed", errores);

  const vigentes = avisosVigentes(cuenta.avisosN, cuenta.ultimoAvisoEn, ahora);
  // La categoría ya está validada arriba (salvo en «reactivar», que no lleva).
  const categoria = medida.tipo === "reactivate" ? null : (medida.categoria as Categoria);
  const base = {
    ok: true as const,
    estadoAnterior: cuenta.estado,
    categoria,
  };

  switch (medida.tipo) {
    case "suspend":
      // Solo se suspende a quien está activo (suspender dos veces o suspender a un bloqueado no tiene sentido).
      if (cuenta.estado !== "active") return rechazo(409, "invalid_transition");
      return {
        ...base,
        estadoNuevo: "suspended",
        suspendidoEn: ahora,
        avisosN: vigentes,
        ultimoAvisoEn: cuenta.ultimoAvisoEn,
      };

    case "block": {
      if (cuenta.estado === "blocked") return rechazo(409, "invalid_transition");
      // Desde «activa» solo se salta directo al bloqueo si la infracción es crítica; el resto exige haber
      // suspendido y revisado antes (decisión humana motivada, doc 11 §5.4 y §6).
      if (cuenta.estado === "active" && CATEGORIAS[categoria as Categoria] !== "critical")
        return rechazo(409, "block_requires_suspension");
      return {
        ...base,
        estadoNuevo: "blocked",
        // El bloqueo CONSERVA la fecha de la suspensión (el gateway sigue rechazando y el historial cuadra); si
        // viene de «activa» (salto directo por infracción crítica) la fecha es ahora. La restricción de la base de
        // datos exige fecha tanto en suspended como en blocked.
        suspendidoEn: cuenta.suspendidoEn ?? ahora,
        avisosN: vigentes,
        ultimoAvisoEn: cuenta.ultimoAvisoEn,
      };
    }

    case "reactivate": {
      // Se reactiva a quien está suspendido (revisión terminada) o bloqueado (reclamación estimada).
      if (cuenta.estado === "active") return rechazo(409, "invalid_transition");
      if (medida.resultado === "clear") {
        // Falso positivo o aclaración válida: sin aviso nuevo.
        return {
          ...base,
          estadoNuevo: "active",
          suspendidoEn: null,
          avisosN: vigentes,
          ultimoAvisoEn: cuenta.ultimoAvisoEn,
        };
      }
      // Incumplimiento real: cuenta como aviso. El TERCER aviso es el bloqueo, no una reactivación.
      if (vigentes >= MAX_AVISOS - 1) return rechazo(409, "third_warning_blocks");
      return {
        ...base,
        estadoNuevo: "active",
        suspendidoEn: null,
        avisosN: vigentes + 1,
        ultimoAvisoEn: ahora,
      };
    }

    case "delete":
      // Solo se borra una cuenta ya bloqueada: antes hubo suspensión, revisión y comunicación a la persona.
      if (cuenta.estado !== "blocked") return rechazo(409, "invalid_transition");
      return {
        ...base,
        estadoNuevo: null,
        suspendidoEn: null,
        avisosN: vigentes,
        ultimoAvisoEn: cuenta.ultimoAvisoEn,
      };
  }
}
