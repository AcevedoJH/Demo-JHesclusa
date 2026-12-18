// @vitest-environment node
// Moderation's transition engine (pure functions: no database or HTTP).
import { describe, expect, it } from "vitest";
import {
  avisosVigentes,
  CATEGORIAS,
  decidir,
  EXPLICACION_MAX,
  EXPLICACION_MIN,
  NOTA_MAX,
  type Aplicada,
  type CuentaActual,
  type Estado,
  type Medida,
  type Rechazo,
} from "@/servidor/moderacion/transiciones";

const AHORA = new Date("2026-12-10T10:00:00Z");
const ANTES = new Date("2026-12-01T09:00:00Z");
const TEXTO = "Una explicación suficientemente larga para la persona.";

const cuenta = (extra: Partial<CuentaActual> = {}): CuentaActual => ({
  rol: "user",
  estado: "active",
  avisosN: 0,
  ultimoAvisoEn: null,
  suspendidoEn: null,
  esUnoMismo: false,
  ...extra,
});
/** An account in the given state, with the suspension date that corresponds to it (the database requires it). */
const en = (estado: Estado, extra: Partial<CuentaActual> = {}) =>
  cuenta({ estado, suspendidoEn: estado === "active" ? null : ANTES, ...extra });

const suspender = (categoria = "third_data"): Medida => ({
  tipo: "suspend",
  categoria,
  explicacion: TEXTO,
});
const bloquear = (categoria = "third_data"): Medida => ({
  tipo: "block",
  categoria,
  explicacion: TEXTO,
});
const reactivar = (resultado: "clear" | "warn" = "clear"): Medida => ({
  tipo: "reactivate",
  resultado,
  explicacion: TEXTO,
});
const borrar = (categoria = "fraud"): Medida => ({ tipo: "delete", categoria });

const ok = (c: CuentaActual, m: Medida): Aplicada => {
  const d = decidir(c, m, AHORA);
  if (!d.ok) throw new Error(`Se esperaba que se pudiera, pero: ${d.codigo}`);
  return d;
};
const no = (c: CuentaActual, m: Medida): Rechazo => {
  const d = decidir(c, m, AHORA);
  if (d.ok) throw new Error("Se esperaba un rechazo");
  return d;
};

describe("matriz estado × medida (qué se puede desde cada estado)", () => {
  // `true` = allowed with a normal (serious) category; "block from active" only with a critical one (tested separately).
  const matriz: Record<Estado, Record<"suspend" | "reactivate" | "block" | "delete", boolean>> = {
    active: { suspend: true, reactivate: false, block: false, delete: false },
    suspended: { suspend: false, reactivate: true, block: true, delete: false },
    blocked: { suspend: false, reactivate: true, block: false, delete: true },
  };
  const medidas = {
    suspend: suspender(),
    reactivate: reactivar(),
    block: bloquear(),
    delete: borrar(),
  };

  for (const estado of Object.keys(matriz) as Estado[]) {
    for (const tipo of Object.keys(medidas) as (keyof typeof medidas)[]) {
      it(`${estado} + ${tipo} → ${matriz[estado][tipo] ? "permitida" : "rechazada"}`, () => {
        const d = decidir(en(estado), medidas[tipo], AHORA);
        expect(d.ok).toBe(matriz[estado][tipo]);
        if (!d.ok)
          expect([d.estado, d.codigo]).toEqual(
            estado === "active" && tipo === "block"
              ? [409, "block_requires_suspension"]
              : [409, "invalid_transition"],
          );
      });
    }
  }
});

describe("suspender", () => {
  it("deja la cuenta suspendida, con fecha de hoy, indefinida y sin tocar los avisos", () => {
    const d = ok(cuenta({ avisosN: 1, ultimoAvisoEn: ANTES }), suspender("spam"));
    expect(d).toMatchObject({
      estadoAnterior: "active",
      estadoNuevo: "suspended",
      suspendidoEn: AHORA,
      avisosN: 1,
      ultimoAvisoEn: ANTES,
      categoria: "spam",
    });
  });
});

describe("bloquear", () => {
  it("desde «suspendida»: bloquea y CONSERVA la fecha de la suspensión", () => {
    const d = ok(en("suspended"), bloquear());
    expect(d).toMatchObject({ estadoNuevo: "blocked", suspendidoEn: ANTES });
  });

  it("desde «activa»: solo si la infracción es CRÍTICA (salto directo); si no, hay que suspender antes", () => {
    for (const [cat, gravedad] of Object.entries(CATEGORIAS)) {
      const d = decidir(cuenta(), bloquear(cat), AHORA);
      if (gravedad === "critical") {
        expect(d.ok, cat).toBe(true);
        expect(d).toMatchObject({ estadoNuevo: "blocked", suspendidoEn: AHORA });
      } else {
        expect(d, cat).toMatchObject({
          ok: false,
          estado: 409,
          codigo: "block_requires_suspension",
        });
      }
    }
  });
});

describe("reactivar", () => {
  it("sin aviso (falso positivo): vuelve a activa, sin fecha y sin avisos nuevos", () => {
    const d = ok(en("suspended", { avisosN: 1, ultimoAvisoEn: ANTES }), reactivar("clear"));
    expect(d).toMatchObject({
      estadoNuevo: "active",
      suspendidoEn: null,
      avisosN: 1,
      ultimoAvisoEn: ANTES,
      categoria: null,
    });
  });

  it("con aviso: suma uno y anota la fecha del aviso", () => {
    const d = ok(en("suspended"), reactivar("warn"));
    expect(d).toMatchObject({ estadoNuevo: "active", avisosN: 1, ultimoAvisoEn: AHORA });
    const d2 = ok(en("suspended", { avisosN: 1, ultimoAvisoEn: ANTES }), reactivar("warn"));
    expect(d2).toMatchObject({ avisosN: 2, ultimoAvisoEn: AHORA });
  });

  it("con 2 avisos vigentes NO se puede reactivar con aviso (sería el tercero: toca bloquear)", () => {
    const d = no(en("suspended", { avisosN: 2, ultimoAvisoEn: ANTES }), reactivar("warn"));
    expect([d.estado, d.codigo]).toEqual([409, "third_warning_blocks"]);
    // …but it can be reactivated WITHOUT a warning (false positive) or blocked.
    expect(
      decidir(en("suspended", { avisosN: 2, ultimoAvisoEn: ANTES }), reactivar("clear"), AHORA).ok,
    ).toBe(true);
    expect(
      decidir(en("suspended", { avisosN: 2, ultimoAvisoEn: ANTES }), bloquear(), AHORA).ok,
    ).toBe(true);
  });

  it("desde «bloqueada» (reclamación estimada) también se reactiva", () => {
    expect(ok(en("blocked"), reactivar("clear")).estadoNuevo).toBe("active");
  });
});

describe("borrar", () => {
  it("solo una cuenta bloqueada; la cuenta deja de existir (estado nuevo nulo)", () => {
    const d = ok(en("blocked"), borrar("illegal"));
    expect(d).toMatchObject({ estadoAnterior: "blocked", estadoNuevo: null, categoria: "illegal" });
  });
});

describe("caducidad de los avisos (12 meses desde el último)", () => {
  const hace = (meses: number, dias = 0) => {
    const f = new Date(AHORA);
    f.setUTCMonth(f.getUTCMonth() - meses);
    f.setUTCDate(f.getUTCDate() - dias);
    return f;
  };
  it("antes de cumplir 12 meses siguen vigentes; al cumplirlos, a 0", () => {
    expect(avisosVigentes(2, hace(11, 20), AHORA)).toBe(2);
    expect(avisosVigentes(2, hace(12), AHORA)).toBe(0); // exactly 12 months: it has already expired
    expect(avisosVigentes(2, hace(13), AHORA)).toBe(0);
  });
  it("sin avisos o sin fecha, 0; nunca más de 3", () => {
    expect(avisosVigentes(0, hace(1), AHORA)).toBe(0);
    expect(avisosVigentes(2, null, AHORA)).toBe(0);
    expect(avisosVigentes(9, hace(1), AHORA)).toBe(3);
  });
  it("con 2 avisos CADUCADOS, reactivar con aviso vuelve a ser el primero (no el tercero)", () => {
    const d = ok(en("suspended", { avisosN: 2, ultimoAvisoEn: hace(13) }), reactivar("warn"));
    expect(d.avisosN).toBe(1);
  });
  it("al suspender o bloquear, los avisos caducados se ponen a 0 en el resultado", () => {
    expect(ok(cuenta({ avisosN: 2, ultimoAvisoEn: hace(13) }), suspender()).avisosN).toBe(0);
  });
});

describe("lo que NUNCA se permite (403, antes que nada)", () => {
  it("sobre uno mismo", () => {
    for (const m of [suspender(), bloquear("security"), reactivar(), borrar()]) {
      const d = no(en("suspended", { esUnoMismo: true }), m);
      expect([d.estado, d.codigo]).toEqual([403, "cannot_act_on_self"]);
    }
  });
  it("sobre el titular, aunque lo pida otra persona (y aunque los datos estén mal: el 403 va primero)", () => {
    const d = no(cuenta({ rol: "owner" }), {
      tipo: "suspend",
      categoria: "inventada",
      explicacion: "",
    });
    expect([d.estado, d.codigo]).toEqual([403, "owner_immutable"]);
  });
  it("un delegado (rol admin) SÍ puede ser moderado: solo el titular es intocable", () => {
    expect(decidir(cuenta({ rol: "admin" }), suspender(), AHORA).ok).toBe(true);
  });
});

describe("validación de los datos (422, con el campo que falla)", () => {
  const campos = (c: CuentaActual, m: Medida) => no(c, m).errores;

  it("categoría inventada, vacía o que intenta colarse por el prototipo", () => {
    for (const cat of ["inventada", "", "constructor", "__proto__", "toString"]) {
      expect(campos(cuenta(), suspender(cat)), cat).toEqual([
        { field: "category", code: "invalid_category" },
      ]);
    }
  });
  it("explicación demasiado corta (los espacios no cuentan) o demasiado larga", () => {
    const corta: Medida = {
      tipo: "suspend",
      categoria: "spam",
      explicacion: " ".repeat(30) + "ab",
    };
    expect(campos(cuenta(), corta)).toEqual([{ field: "explanation", code: "too_short" }]);
    const justa: Medida = { ...corta, explicacion: "x".repeat(EXPLICACION_MIN) };
    expect(decidir(cuenta(), justa, AHORA).ok).toBe(true);
    const larga: Medida = { ...corta, explicacion: "x".repeat(EXPLICACION_MAX + 1) };
    expect(campos(cuenta(), larga)).toEqual([{ field: "explanation", code: "too_long" }]);
  });
  it("la nota interna tiene tope", () => {
    const m: Medida = { ...suspender(), nota: "x".repeat(NOTA_MAX + 1) };
    expect(campos(cuenta(), m)).toEqual([{ field: "internal_note", code: "too_long" }]);
  });
  it("reactivar y borrar no piden categoría; borrar tampoco explicación", () => {
    expect(decidir(en("suspended"), reactivar(), AHORA).ok).toBe(true);
    expect(decidir(en("blocked"), borrar(), AHORA).ok).toBe(true);
    expect(campos(en("blocked"), { tipo: "delete", categoria: "nada" })).toEqual([
      { field: "category", code: "invalid_category" },
    ]);
  });
  it("los datos se validan antes que el estado: dato malo en estado imposible da 422, no 409", () => {
    expect(no(en("blocked"), suspender("inventada")).estado).toBe(422);
  });
});

describe("pureza: no modifica lo que recibe", () => {
  it("la cuenta y la medida quedan intactas", () => {
    const c = Object.freeze(en("suspended", { avisosN: 1, ultimoAvisoEn: ANTES }));
    const m = Object.freeze(reactivar("warn"));
    expect(() => decidir(c, m, AHORA)).not.toThrow();
    expect(c.avisosN).toBe(1);
  });
});
