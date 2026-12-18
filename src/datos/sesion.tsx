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
  /** Actualiza nombre de usuario y avatar de la sesión abierta (tras guardarlos en el servidor), sin recargar. */
  actualizarPerfil(cambios: { nombre: string; avatar: string | null }): void;
}

const ContextoSesion = createContext<ValorSesion | null>(null);

export function ProveedorSesion({
  children,
  usuarioInicial,
}: {
  children: ReactNode;
  /** Solo para pruebas de pantallas sueltas: arranca con esta persona ya dentro, sin consultar a la fuente. */
  usuarioInicial?: Usuario;
}) {
  const datos = useDatos();
  const [sesion, setSesion] = useState<EstadoSesion>(
    usuarioInicial ? { estado: "autenticado", usuario: usuarioInicial } : { estado: "cargando" },
  );

  // Al abrir la aplicación: ¿había ya una sesión guardada?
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

/** Acceso a la sesión desde cualquier componente de cliente. */
export function useSesion(): ValorSesion {
  const contexto = useContext(ContextoSesion);
  if (!contexto) throw new Error("useSesion debe usarse dentro de <ProveedorSesion>");
  return contexto;
}

/** La persona con sesión abierta, o `null` si aún no hay (cargando o anónimo). Para decidir qué se MUESTRA. */
export function useUsuarioActual(): Usuario | null {
  const { sesion } = useSesion();
  return sesion.estado === "autenticado" ? sesion.usuario : null;
}
