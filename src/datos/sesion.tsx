"use client";

/**
 * Sesión de la persona (simulada hasta que exista el servidor real).
 * Guarda quién ha iniciado sesión y ofrece iniciar() y cerrar() a cualquier pantalla.
 * Los datos salen de la fuente de datos (datos/fuente.tsx), así que cuando exista el backend
 * esta pieza sigue igual: solo cambia quién responde.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useDatos } from "./fuente";
import type { CodigoDosFactores, ResultadoInicioSesion, Usuario } from "./tipos";

/** Estados posibles: leyendo la sesión guardada, sin sesión o con sesión. */
export type EstadoSesion =
  { estado: "cargando" } | { estado: "anonimo" } | { estado: "autenticado"; usuario: Usuario };

interface ValorSesion {
  sesion: EstadoSesion;
  /**
   * Primer paso: correo y contraseña. Si todo va bien con 2FA desactivado, la sesión queda abierta;
   * con 2FA activado devuelve `dos_factores` (sin sesión) y hay que llamar a `completarDosFactores`.
   */
  iniciar(correo: string, clave: string): Promise<ResultadoInicioSesion>;
  /** Segundo paso (código de la app o de recuperación): devuelve true y abre la sesión si es correcto. */
  completarDosFactores(codigo: CodigoDosFactores): Promise<boolean>;
  cerrar(): Promise<void>;
  /** La sesión ha caducado en el servidor (401): se olvida la sesión local sin llamar a la red. */
  caducar(): void;
}

const ContextoSesion = createContext<ValorSesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const datos = useDatos();
  const [sesion, setSesion] = useState<EstadoSesion>({ estado: "cargando" });

  // Al abrir la aplicación: ¿había ya una sesión guardada?
  useEffect(() => {
    let activo = true;
    datos.acceso.obtenerSesion().then((usuario) => {
      if (activo) setSesion(usuario ? { estado: "autenticado", usuario } : { estado: "anonimo" });
    });
    return () => {
      activo = false;
    };
  }, [datos]);

  const iniciar = useCallback(
    async (correo: string, clave: string) => {
      const resultado = await datos.acceso.iniciarSesion(correo, clave);
      if (resultado.tipo === "ok") setSesion({ estado: "autenticado", usuario: resultado.usuario });
      return resultado;
    },
    [datos],
  );

  const completarDosFactores = useCallback(
    async (codigo: CodigoDosFactores) => {
      const usuario = await datos.acceso.completarDosFactores(codigo);
      if (!usuario) return false;
      setSesion({ estado: "autenticado", usuario });
      return true;
    },
    [datos],
  );

  const cerrar = useCallback(async () => {
    await datos.acceso.cerrarSesion();
    setSesion({ estado: "anonimo" });
  }, [datos]);

  const caducar = useCallback(() => setSesion({ estado: "anonimo" }), []);

  const valor = useMemo(
    () => ({ sesion, iniciar, completarDosFactores, cerrar, caducar }),
    [sesion, iniciar, completarDosFactores, cerrar, caducar],
  );
  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>;
}

/** Acceso a la sesión desde cualquier componente de cliente. */
export function useSesion(): ValorSesion {
  const contexto = useContext(ContextoSesion);
  if (!contexto) throw new Error("useSesion debe usarse dentro de <ProveedorSesion>");
  return contexto;
}
