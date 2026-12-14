/**
 * Tokens de gateway de EJEMPLO (mock). Un token es la credencial que usa Claude Code para llegar a
 * los servidores a través del panel (nunca es una credencial de Anthropic; ADR-011). El valor completo
 * solo se devuelve al crearlo; en el servidor real únicamente se guarda su huella (hash).
 */
import { ErrorFuente } from "../errores";
import type { FuenteTokens } from "../fuente";
import type { TokenGateway } from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

export interface OpcionesTokensMock {
  latenciaMs?: number;
  ahora?: () => Date;
}

/** Genera un token de ejemplo: prefijo «jah_ejemplo_» y 32 caracteres hexadecimales aleatorios. */
function generarToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return "jah_ejemplo_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function crearFuenteTokensMock(opciones: OpcionesTokensMock = {}): FuenteTokens {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  const t0 = reloj().getTime();
  const iso = (ms: number) => new Date(ms).toISOString();

  let tokens: TokenGateway[] = [
    {
      id: "t-portatil",
      nombre: "Claude Code — portátil",
      alcance: ["Instagram RecuperaFit"],
      creadoEn: iso(t0 - 30 * 86_400_000),
      ultimoUso: iso(t0 - 2 * 3_600_000),
      caducaEn: iso(t0 + 60 * 86_400_000),
      avisoDias: 14,
      estado: "active",
    },
    {
      id: "t-pruebas",
      nombre: "Pruebas",
      alcance: "all",
      creadoEn: iso(t0 - 60 * 86_400_000),
      ultimoUso: null,
      caducaEn: null,
      avisoDias: null,
      estado: "revoked",
    },
  ];
  let contador = 0;

  return {
    async listar() {
      await esperar();
      return structuredClone(tokens);
    },

    async crear(nombre, alcance, caducidad) {
      await esperar();
      const limpio = nombre.trim();
      if (limpio === "" || limpio.length > 80) {
        throw new ErrorFuente("validacion", {
          problemas: [{ campo: "texto", mensaje: "Nombre obligatorio (máx. 80)" }],
        });
      }
      const dias = caducidad?.dias ?? null;
      const aviso = caducidad?.avisoDias ?? null;
      if (
        (dias !== null && (!Number.isInteger(dias) || dias < 1 || dias > 3650)) ||
        (aviso !== null && ![3, 7, 14, 30].includes(aviso)) ||
        (aviso !== null && dias === null)
      )
        throw new ErrorFuente("validacion");
      const registro: TokenGateway = {
        id: `t-${++contador}-${Math.random().toString(16).slice(2, 6)}`,
        nombre: limpio,
        alcance,
        creadoEn: reloj().toISOString(),
        ultimoUso: null,
        caducaEn: dias === null ? null : iso(reloj().getTime() + dias * 86_400_000),
        avisoDias: aviso,
        estado: "active",
      };
      tokens = [registro, ...tokens];
      return { token: generarToken(), registro: structuredClone(registro) };
    },

    async revocar(id) {
      await esperar();
      const t = tokens.find((x) => x.id === id);
      if (!t) throw new ErrorFuente("no_existe");
      t.estado = "revoked";
      return structuredClone(t);
    },

    async borrar(id) {
      await esperar();
      const t = tokens.find((x) => x.id === id);
      if (!t) throw new ErrorFuente("no_existe");
      if (t.estado !== "revoked") throw new ErrorFuente("estado");
      tokens = tokens.filter((x) => x.id !== id);
    },
  };
}
