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
import type { Usuario } from "./tipos";

/** Estados posibles: leyendo la sesión guardada, sin sesión o con sesión. */
export type EstadoSesion =
  { estado: "cargando" } | { estado: "anonimo" } | { estado: "autenticado"; usuario: Usuario };

interface ValorSesion {
  sesion: EstadoSesion;
  /** Inicia sesión; devuelve true si las credenciales eran válidas. */
  iniciar(correo: string, clave: string): Promise<boolean>;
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
      const usuario = await datos.acceso.iniciarSesion(correo, clave);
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
    () => ({ sesion, iniciar, cerrar, caducar }),
    [sesion, iniciar, cerrar, caducar],
  );
  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>;
}

/** Acceso a la sesión desde cualquier componente de cliente. */
export function useSesion(): ValorSesion {
  const contexto = useContext(ContextoSesion);
  if (!contexto) throw new Error("useSesion debe usarse dentro de <ProveedorSesion>");
  return contexto;
}
