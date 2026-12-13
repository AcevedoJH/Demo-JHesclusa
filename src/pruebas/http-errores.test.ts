// Traducción de errores de la API (doc 15 §5) a códigos de la interfaz.
import { describe, expect, it } from "vitest";
import { segundosDeRetryAfter, traducirError } from "@/datos/http/errores";

describe("traducirError: por código del servidor", () => {
  it.each([
    ["unauthenticated", 401, "no_autenticado"],
    ["forbidden", 403, "prohibido"],
    ["owner_immutable", 403, "prohibido"],
    ["account_suspended", 403, "cuenta_suspendida"],
    ["not_found", 404, "no_existe"],
    ["validation_failed", 422, "validacion"],
    ["publish_at_too_soon", 422, "fecha_proxima"],
    ["version_conflict", 412, "version"],
    ["already_processed", 409, "estado"],
    ["rate_limited", 429, "demasiadas_peticiones"],
    ["invalid_invitation", 422, "invitacion_invalida"],
    ["invitation_locked", 422, "invitacion_bloqueada"],
    ["underage", 422, "menor"],
    ["already_registered", 409, "ya_registrado"],
    ["deletion_blocked_by_penalty", 409, "baja_no_disponible"],
    ["email_blocked", 409, "correo_bloqueado"],
    ["invitation_exists", 409, "invitacion_existente"],
    ["trust_required", 422, "confianza"],
    ["host_blocked", 422, "url_no_permitida"],
    ["ssrf_blocked", 422, "url_no_permitida"],
    ["content_blocked", 422, "contenido_bloqueado"],
    ["invalid_password", 403, "clave"],
    ["two_factor_missing", 403, "sin_2fa"],
    ["limit_reached", 429, "limite"],
    ["upstream_error", 502, "servidor"],
    ["internal_error", 500, "servidor"],
  ])("«%s» (%i) → %s", (code, estado, esperado) => {
    expect(traducirError(estado, { code }).codigo).toBe(esperado);
  });

  it("manda el código del servidor sobre el estado HTTP", () => {
    expect(traducirError(422, { code: "underage" }).codigo).toBe("menor");
  });
});

describe("traducirError: por estado HTTP (sin código conocido)", () => {
  it.each([
    [401, "no_autenticado"],
    [403, "prohibido"],
    [404, "no_existe"],
    [409, "estado"],
    [412, "version"],
    [422, "validacion"],
    [429, "demasiadas_peticiones"],
    [500, "servidor"],
    [503, "servidor"],
    [418, "inesperado"],
  ])("%i → %s", (estado, esperado) => {
    expect(traducirError(estado, null).codigo).toBe(esperado);
    expect(traducirError(estado, { code: "algo_nuevo" }).codigo).toBe(esperado);
  });
});

describe("traducirError: detalle", () => {
  it("lleva la versión actual en un 412", () => {
    const e = traducirError(412, { code: "version_conflict", current_version: 7 });
    expect(e.detalle.versionActual).toBe(7);
  });
  it("traduce los campos con error a los de la interfaz y descarta los desconocidos", () => {
    const e = traducirError(422, {
      code: "validation_failed",
      errors: [
        { field: "caption", code: "too_long" },
        { field: "alt_text", message: "demasiado" },
        { field: "publish_at", code: "past" },
        { field: "otro", code: "x" },
      ],
    });
    expect(e.detalle.problemas).toEqual([
      { campo: "texto", mensaje: "too_long" },
      { campo: "textoAlt", mensaje: "demasiado" },
      { campo: "publicarEn", mensaje: "past" },
    ]);
  });
  it("en una validación lleva el campo y el motivo (configuración de módulo: «tg_chat»)", () => {
    const e = traducirError(422, {
      code: "validation_failed",
      errors: [{ field: "tg_chat", code: "invalid_format" }],
    });
    expect(e.codigo).toBe("validacion");
    expect(e.detalle.campo).toBe("tg_chat");
    expect(e.detalle.motivo).toBe("invalid_format");
  });
  it("en un 429 lleva los segundos de Retry-After (redondeados hacia arriba)", () => {
    expect(traducirError(429, null, { retryAfter: "12" }).detalle.esperarSegundos).toBe(12);
    expect(traducirError(429, null, { retryAfter: "1.2" }).detalle.esperarSegundos).toBe(2);
    expect(
      traducirError(429, null, { retryAfter: "mañana" }).detalle.esperarSegundos,
    ).toBeUndefined();
  });
  it("lleva los intentos restantes de una invitación y el id de petición", () => {
    const e = traducirError(422, {
      code: "invalid_invitation",
      attempts_left: 2,
      request_id: "r1",
    });
    expect(e.detalle.intentosRestantes).toBe(2);
    expect(e.detalle.idPeticion).toBe("r1");
    expect(traducirError(500, null, { idPeticion: "r2" }).detalle.idPeticion).toBe("r2");
  });
  it("segundosDeRetryAfter ignora vacíos y negativos", () => {
    expect(segundosDeRetryAfter(null)).toBeNull();
    expect(segundosDeRetryAfter("-3")).toBeNull();
  });
});
