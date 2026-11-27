"use client";

/**
 * «Fuente de datos» de la interfaz: el CONTRATO que cualquier origen de datos debe cumplir.
 * Hoy hay una implementación de ejemplo (mock). Cuando exista el backend, se escribirá otra
 * que llame a la API (doc 15) y las pantallas NO cambian: solo se sustituye aquí.
 */
import { createContext, useContext, type ReactNode } from "react";
import type {
  DeclaracionUsuario,
  EstadoCuentaSuspendida,
  SolicitudRegistro,
  ResultadoRegistro,
} from "./tipos";
import { fuenteMock } from "./mock";

/** Operaciones de acceso y cuenta (registro, invitación, cuenta suspendida). */
export interface FuenteAcceso {
  /** Si el token de invitación es válido, devuelve el correo invitado; si no, null (sin más detalle). */
  consultarInvitacion(token: string): Promise<{ correo: string } | null>;
  /** Crea la cuenta. El servidor repite SIEMPRE todas las comprobaciones. */
  registrar(solicitud: SolicitudRegistro): Promise<ResultadoRegistro>;
  /** Estado de la cuenta suspendida de la persona con sesión (aviso 1, 2 o 3). */
  estadoCuentaSuspendida(): Promise<EstadoCuentaSuspendida>;
  /** Envía la declaración del usuario para la revisión humana. */
  enviarDeclaracion(declaracion: DeclaracionUsuario): Promise<void>;
}

/** Conjunto de todas las fuentes de datos. Se amplía con cada fase (bandeja, servidores…). */
export interface FuenteDatos {
  acceso: FuenteAcceso;
}

const ContextoDatos = createContext<FuenteDatos>(fuenteMock);

/** Ofrece la fuente de datos a la aplicación (por defecto, la de ejemplo). */
export function ProveedorDatos({
  children,
  fuente = fuenteMock,
}: {
  children: ReactNode;
  /** Permite inyectar otra fuente (por ejemplo, en las pruebas). */
  fuente?: FuenteDatos;
}) {
  return <ContextoDatos.Provider value={fuente}>{children}</ContextoDatos.Provider>;
}

/** Acceso a la fuente de datos desde cualquier componente de cliente. */
export function useDatos(): FuenteDatos {
  return useContext(ContextoDatos);
}
