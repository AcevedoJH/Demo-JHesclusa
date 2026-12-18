"use client";

/**
 * The person's session (simulated until the real server exists).
 * It stores who has signed in and offers iniciar() and cerrar() to any screen.
 * The data come from the data source (datos/fuente.tsx), so when the backend exists
 * this piece stays the same: only who answers changes.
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

/** Possible states: reading the stored session, no session or with a session. */
export type EstadoSesion =
  { estado: "cargando" } | { estado: "anonimo" } | { estado: "autenticado"; usuario: Usuario };

interface ValorSesion {
  sesion: EstadoSesion;
  /**
   * First step: email and password. If all goes well with 2FA disabled, the session is left open;
   * with 2FA enabled it returns `dos_factores` (no session) and `completarDosFactores` must be called.
   */
  iniciar(correo: string, clave: string): Promise<ResultadoInicioSesion>;
  /** Second step (app or recovery code): returns true and opens the session if correct. */
  completarDosFactores(codigo: CodigoDosFactores): Promise<boolean>;
  cerrar(): Promise<void>;
  /** The session has expired on the server (401): the local session is forgotten without calling the network. */
  caducar(): void;
  /** Updates the open session's user name and avatar (after saving them on the server), without reloading. */
  actualizarPerfil(cambios: { nombre: string; avatar: string | null }): void;
}

const ContextoSesion = createContext<ValorSesion | null>(null);

export function ProveedorSesion({
  children,
  usuarioInicial,
}: {
  children: ReactNode;
  /** For single-screen tests only: starts with this person already inside, without querying the source. */
  usuarioInicial?: Usuario;
}) {
  const datos = useDatos();
  const [sesion, setSesion] = useState<EstadoSesion>(
    usuarioInicial ? { estado: "autenticado", usuario: usuarioInicial } : { estado: "cargando" },
  );

  // On opening the application: was there already a stored session?
  useEffect(() => {
    if (usuarioInicial) return;
    let activo = true;
    datos.acceso.obtenerSesion().then((usuario) => {
      if (activo) setSesion(usuario ? { estado: "autenticado", usuario } : { estado: "anonimo" });
    });
    return () => {
      activo = false;
    };
  }, [datos, usuarioInicial]);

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

  const actualizarPerfil = useCallback(
    (cambios: { nombre: string; avatar: string | null }) =>
      setSesion((s) =>
        s.estado === "autenticado"
          ? { estado: "autenticado", usuario: { ...s.usuario, ...cambios } }
          : s,
      ),
    [],
  );

  const valor = useMemo(
    () => ({ sesion, iniciar, completarDosFactores, cerrar, caducar, actualizarPerfil }),
    [sesion, iniciar, completarDosFactores, cerrar, caducar, actualizarPerfil],
  );
  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>;
}

/** Access to the session from any client component. */
export function useSesion(): ValorSesion {
  const contexto = useContext(ContextoSesion);
  if (!contexto) throw new Error("useSesion debe usarse dentro de <ProveedorSesion>");
  return contexto;
}

/** The signed-in person, or `null` if there is none yet (loading or anonymous). To decide what is SHOWN. */
export function useUsuarioActual(): Usuario | null {
  const { sesion } = useSesion();
  return sesion.estado === "autenticado" ? sesion.usuario : null;
}
