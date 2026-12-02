// Del error del servidor al texto del alta de un servidor externo (BE-6, 6.4).
import { describe, expect, it } from "vitest";
import { ErrorFuente } from "@/datos/errores";
import { traducirError } from "@/datos/http/errores";
import { claveErrorAltaExterna } from "@/lib/erroresAltaExterna";

const desde = (estado: number, code: string, motivo?: string) =>
  traducirError(estado, { code, errors: motivo ? [{ field: "url", code: motivo }] : undefined });

describe("claveErrorAltaExterna", () => {
  it.each([
    [422, "ssrf_blocked", "ip_literal", "extErrIp"],
    [422, "ssrf_blocked", "direccion_no_publica", "extErrPrivate"],
    [422, "host_blocked", "host_bloqueado", "extErrBlocked"],
    [422, "server_check_failed", "token_rejected", "extErrToken"],
    [422, "server_check_failed", "not_mcp", "extErrNotMcp"],
    [422, "server_check_failed", "invalid_tool_name", "extErrTools"],
    [422, "trust_required", "declaration_outdated", "extErrOutdated"],
    [409, "limit_reached", "external_limit", "extErrLimit"],
  ])("%i %s (%s) → %s", (estado, code, motivo, clave) => {
    expect(claveErrorAltaExterna(desde(estado, code, motivo))).toBe(clave);
  });
  it("sin motivo, con motivo desconocido o con otro tipo de error → null (mensaje general)", () => {
    expect(claveErrorAltaExterna(desde(422, "ssrf_blocked"))).toBeNull();
    expect(claveErrorAltaExterna(desde(422, "ssrf_blocked", "algo_nuevo"))).toBeNull();
    expect(claveErrorAltaExterna(desde(409, "already_exists"))).toBeNull();
    expect(claveErrorAltaExterna(new Error("x"))).toBeNull();
    expect(claveErrorAltaExterna(new ErrorFuente("red"))).toBeNull();
  });
});
