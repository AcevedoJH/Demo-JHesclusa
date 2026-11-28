"use client";

/**
 * Estado compartido de la cola de moderación: los casos se cargan UNA vez y los usan la pantalla
 * «Moderación» y el contador del menú lateral. Solo se piden si la persona tiene el permiso de
 * moderación (`activo`); si no, ni se consulta (y el servidor real lo rechazaría igualmente).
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
import { useDatos } from "@/datos/fuente";
import type { CasoModeracion } from "@/datos/tipos";

interface ValorModeracion {
  casos: CasoModeracion[];
  cargando: boolean;
  error: unknown;
  /** Vuelve a pedir la cola tras un fallo de carga. */
  recargar(): void;
  /** Casos que aún esperan revisión (el contador del menú). */
  abiertos: number;
  /** Sustituye un caso por su versión más reciente (p. ej. tras resolverlo). */
  reemplazar(caso: CasoModeracion): void;
}

const ContextoModeracion = createContext<ValorModeracion | null>(null);

export function ProveedorModeracion({
  activo,
  children,
}: {
  /** true si la persona puede ver la moderación. */
  activo: boolean;
  children: ReactNode;
}) {
  const datos = useDatos();
  const [casos, setCasos] = useState<CasoModeracion[]>([]);
  const [cargando, setCargando] = useState(activo);
  const [error, setError] = useState<unknown>(false);
  const [intento, setIntento] = useState(0);
  const recargar = useCallback(() => {
    setError(false);
    setCargando(true);
    setIntento((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    datos.moderacion
      .listar()
      .then((lista) => {
        if (!vivo) return;
        setCasos(lista);
        setCargando(false);
      })
      .catch((err) => {
        if (!vivo) return;
        setError(err);
        setCargando(false);
      });
    return () => {
      vivo = false;
    };
  }, [datos, activo, intento]);

  const reemplazar = useCallback(
    (caso: CasoModeracion) => setCasos((lista) => lista.map((c) => (c.id === caso.id ? caso : c))),
    [],
  );
  const abiertos = casos.filter((c) => c.estado !== "done").length;

  const valor = useMemo(
    () => ({ casos, cargando, error, recargar, abiertos, reemplazar }),
    [casos, cargando, error, recargar, abiertos, reemplazar],
  );
  return <ContextoModeracion.Provider value={valor}>{children}</ContextoModeracion.Provider>;
}

/** Acceso a la cola de moderación desde cualquier componente del panel. */
export function useModeracion(): ValorModeracion {
  const contexto = useContext(ContextoModeracion);
  if (!contexto) throw new Error("useModeracion debe usarse dentro de <ProveedorModeracion>");
  return contexto;
}
