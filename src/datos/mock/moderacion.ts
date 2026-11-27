/**
 * Cola de moderación de EJEMPLO (mock). Reproduce las reglas del doc 11 §5.4 y §6:
 *  - toda detección espera la revisión de una persona (nada se bloquea solo),
 *  - la motivación de la decisión es obligatoria (hasta 500 caracteres),
 *  - falso positivo → se reactiva sin aviso; incumplimiento real → se reactiva con aviso;
 *  - al TERCER aviso la cuenta se bloquea: «reactivar con aviso» ya no está permitido,
 *  - un caso resuelto no se puede resolver otra vez.
 * Los casos y extractos son ficticios.
 */
import { ErrorFuente } from "../errores";
import type { FuenteModeracion } from "../fuente";
import type { CasoModeracion } from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

export const MAX_MOTIVO = 500;

export interface OpcionesModeracionMock {
  latenciaMs?: number;
  /** Reloj inyectable para que las pruebas tengan fechas fijas. */
  ahora?: () => Date;
}

const HORA = 3_600_000;

export function crearFuenteModeracionMock(opciones: OpcionesModeracionMock = {}): FuenteModeracion {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  const ahora = reloj().getTime();
  const en = (horas: number) => new Date(ahora + horas * HORA).toISOString();

  const casos: CasoModeracion[] = [
    {
      id: "c-1",
      usuario: "ana@ejemplo.com",
      categoria: "thirdPartyData",
      severidad: "grave",
      detectado: en(-3),
      vence: en(72),
      regla: "PII-DNI v1.2",
      avisos: 0,
      extracto: "…mi vecino Luis, DNI 12345678Z, vive en…",
      declaracion: null,
      estado: "open",
    },
    {
      id: "c-2",
      usuario: "marta@ejemplo.com",
      categoria: "phishing",
      severidad: "critical",
      detectado: en(-4),
      vence: en(24),
      regla: "PHISH-URL v1.0",
      avisos: 1,
      extracto: "…verifica tu cuenta en http://banc0-seguro.example…",
      declaracion: "Fue un enlace que me pasaron, no sabía que era falso.",
      estado: "statement",
    },
    {
      // Ya tiene 2 avisos: el siguiente es el tercero y toca bloquear (doc 11 §5.4).
      id: "c-3",
      usuario: "luis@ejemplo.com",
      categoria: "thirdPartyData",
      severidad: "grave",
      detectado: en(-26),
      vence: en(46),
      regla: "PII-DNI v1.2",
      avisos: 2,
      extracto: "…mi compañera Elena, DNI 87654321X…",
      declaracion: null,
      estado: "open",
    },
  ];

  return {
    async listar() {
      await esperar();
      return structuredClone(casos);
    },

    async resolver(id, decision, motivo) {
      await esperar();
      const caso = casos.find((c) => c.id === id);
      if (!caso) throw new ErrorFuente("no_existe");
      if (caso.estado === "done") throw new ErrorFuente("estado");
      const limpio = motivo.trim();
      if (limpio === "" || limpio.length > MAX_MOTIVO) throw new ErrorFuente("validacion");
      // Tercer aviso: no se puede reactivar con aviso, hay que bloquear.
      if (decision === "reactivate_warn" && caso.avisos >= 2) throw new ErrorFuente("validacion");

      caso.estado = "done";
      caso.decision = decision;
      if (decision === "reactivate_warn") caso.avisos += 1;
      return structuredClone(caso);
    },
  };
}
