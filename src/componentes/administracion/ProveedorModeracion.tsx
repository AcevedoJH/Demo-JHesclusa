"use client";

/**
 * Shared state of the moderation queue: cases are loaded ONCE and used by the "Moderation" screen
 * and the sidebar counter. They are only requested if the person has the moderation permission
 * (`activo`); otherwise nothing is even queried (and the real server would reject it anyway).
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
  /** Asks for the queue again after a load failure. */
  recargar(): void;
  /** Cases still awaiting review (the menu counter). */
  abiertos: number;
  /** Replaces a case with its latest version (e.g. after resolving it). */
  reemplazar(caso: CasoModeracion): void;
}

const ContextoModeracion = createContext<ValorModeracion | null>(null);

export function ProveedorModeracion({
  activo,
  children,
}: {
  /** true if the person can see moderation. */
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

/** Access to the moderation queue from any panel component. */
export function useModeracion(): ValorModeracion {
  const contexto = useContext(ContextoModeracion);
  if (!contexto) throw new Error("useModeracion debe usarse dentro de <ProveedorModeracion>");
  return contexto;
}
