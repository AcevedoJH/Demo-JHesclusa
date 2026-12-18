/**
 * Transition engine of manual moderation.
 *
 * It is a PURE FUNCTION: it receives the account's current state and the measure the owner wants to apply, and answers
 * "it can be done and the account ends up like this" or "it cannot, and this is the reason". It does not touch the database, uses no HTTP nor
 * reads the clock (the time is given to it): so its rules are tested one by one, without setting anything up, and the part with effects
 * only has to call it and store the result.
 *
 * The state diagram (an account is always in ONE of the three):
 *
 *     ┌──────────── reactivate (with or without warning) ───┐
 *     ▼                                                      │
 *   active ──── suspend ────► suspended ──── block ────► blocked ──── delete ────► (deleted)
 *     │                          ▲  │                       │
 *     └── block (CRITICAL only) ─┼──┼───────────────────────┘
 *                                │  └── reactivate (appeal upheld) ──► active
 *
 * Rules behind it (approved by the owner):
 *  - Suspension is INDEFINITE: there is no automatic period, it is only lifted with "reactivate".
 *  - Only an already suspended and reviewed account is blocked, except for a CRITICAL violation (direct jump).
 *  - Only an already blocked account is deleted.
 *  - Warnings go from 0 to 3 and each one expires 12 months after the last. The third warning blocks: with 2 warnings
 *    in force one cannot "reactivate with a warning" (it would be the third); the account must be blocked.
 *  - The owner does not act on themselves and nobody acts on the owner.
 */

export type Estado = "active" | "suspended" | "blocked";
export type TipoMedida = "suspend" | "reactivate" | "block" | "delete";
export type Gravedad = "critical" | "grave" | "light";

/** The 9 categories of the reasons template with their severity. Single source of truth. */
export const CATEGORIAS = {
  security: "critical",
  illegal: "critical",
  fraud: "critical",
  // Creating another account to evade a suspension or a block: critical because it allows jumping straight to the block.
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

/** Minimum and maximum of the explanation the person will see (the mock-up asks for ≥ 20 so it is not just a "for spam"). */
export const EXPLICACION_MIN = 20;
export const EXPLICACION_MAX = 1500;
export const NOTA_MAX = 300;
/** Each warning expires 12 months after the last one. */
export const MESES_CADUCIDAD_AVISO = 12;
export const MAX_AVISOS = 3;

/** What the owner wants to do (already extracted from the request body). */
export type Medida =
  | { tipo: "suspend"; categoria: string; explicacion: string; nota?: string }
  | { tipo: "block"; categoria: string; explicacion: string; nota?: string }
  | { tipo: "reactivate"; resultado: "clear" | "warn"; explicacion: string; nota?: string }
  | { tipo: "delete"; categoria: string; nota?: string };

/** How the account being acted on currently is. */
export interface CuentaActual {
  rol: string;
  estado: Estado;
  avisosN: number;
  ultimoAvisoEn: Date | null;
  /** Since when it has been suspended or blocked (`null` if active). */
  suspendidoEn: Date | null;
  /** Is it the deciding person's own account? (the owner does not moderate themselves). */
  esUnoMismo: boolean;
}

/**
 * Why it is rejected. `estado` is the HTTP code that will be used:
 *  - 403: never allowed (on oneself or on the owner);
 *  - 409: the account is not in a state that allows it (conflict with the current state);
 *  - 422: the request's data is not valid (category, explanation…).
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
  /** Fields with errors (only in 422). */
  errores?: { field: string; code: string }[];
}

/** How the account ends up if the measure is applied. `null` in `estado` = the account is deleted. */
export interface Aplicada {
  ok: true;
  estadoAnterior: Estado;
  /** `null` if the measure is delete (the account ceases to exist). */
  estadoNuevo: Estado | null;
  /** Column `suspendido_en`: date when suspending; kept when blocking; `null` when reactivating. */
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
 * Warnings that count TODAY: the stored ones, or 0 if the last one is already 12 months old.
 * (It is computed when deciding, with no scheduled task: nothing has to be remembered to "expire".)
 */
export function avisosVigentes(avisosN: number, ultimoAvisoEn: Date | null, ahora: Date): number {
  if (avisosN <= 0 || !ultimoAvisoEn) return 0;
  const caduca = new Date(ultimoAvisoEn);
  caduca.setUTCMonth(caduca.getUTCMonth() + MESES_CADUCIDAD_AVISO);
  return ahora >= caduca ? 0 : Math.min(avisosN, MAX_AVISOS);
}

/** Checks the measure's DATA (format), without looking at the account's state. Returns the fields with errors. */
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
 * The central function: can `medida` be applied to `cuenta` now and how does it end up?
 * The order of the checks matters: first what is NEVER allowed (403), then the data (422) and lastly
 * the state (409). This way the owner always sees the most important reason first.
 */
export function decidir(cuenta: CuentaActual, medida: Medida, ahora: Date): Decision {
  if (cuenta.esUnoMismo) return rechazo(403, "cannot_act_on_self");
  if (cuenta.rol === "owner") return rechazo(403, "owner_immutable");

  const errores = erroresDeDatos(medida);
  if (errores.length > 0) return rechazo(422, "validation_failed", errores);

  const vigentes = avisosVigentes(cuenta.avisosN, cuenta.ultimoAvisoEn, ahora);
  // The category is already validated above (except in "reactivate", which carries none).
  const categoria = medida.tipo === "reactivate" ? null : (medida.categoria as Categoria);
  const base = {
    ok: true as const,
    estadoAnterior: cuenta.estado,
    categoria,
  };

  switch (medida.tipo) {
    case "suspend":
      // Only someone who is active is suspended (suspending twice or suspending a blocked account makes no sense).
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
      // From "active" one only jumps straight to the block if the violation is critical; otherwise one must have
      // suspended and reviewed first (a reasoned human decision).
      if (cuenta.estado === "active" && CATEGORIAS[categoria as Categoria] !== "critical")
        return rechazo(409, "block_requires_suspension");
      return {
        ...base,
        estadoNuevo: "blocked",
        // The block KEEPS the suspension date (the gateway keeps rejecting and the history adds up); if it
        // comes from "active" (direct jump for a critical violation) the date is now. The database
        // constraint requires a date in both suspended and blocked.
        suspendidoEn: cuenta.suspendidoEn ?? ahora,
        avisosN: vigentes,
        ultimoAvisoEn: cuenta.ultimoAvisoEn,
      };
    }

    case "reactivate": {
      // Someone suspended (review finished) or blocked (appeal upheld) is reactivated.
      if (cuenta.estado === "active") return rechazo(409, "invalid_transition");
      if (medida.resultado === "clear") {
        // False positive or valid clarification: no new warning.
        return {
          ...base,
          estadoNuevo: "active",
          suspendidoEn: null,
          avisosN: vigentes,
          ultimoAvisoEn: cuenta.ultimoAvisoEn,
        };
      }
      // Real violation: it counts as a warning. The THIRD warning is the block, not a reactivation.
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
      // Only an already blocked account is deleted: before that there was a suspension, a review and a notification to the person.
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
