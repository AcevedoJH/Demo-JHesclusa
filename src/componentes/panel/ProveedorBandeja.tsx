"use client";

/**
 * Estado compartido de la bandeja: la lista de publicaciones se carga UNA vez y la usan la
 * bandeja, el historial y el contador de la barra lateral. Se mantiene al día con los eventos
 * en tiempo real de la fuente de datos (en el servidor real llegan por SSE).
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
import type { AvisosBandeja, Publicacion } from "@/datos/tipos";

interface ValorBandeja {
  publicaciones: Publicacion[];
  cargando: boolean;
  /** true si falló la carga inicial. */
  error: unknown;
  avisos: AvisosBandeja | null;
  recargar(): void;
  /** Sustituye (o añade) una publicación con la versión más reciente. */
  reemplazar(publicacion: Publicacion): void;
  /** Quita una publicación de la lista (se eliminó para siempre). */
  quitar(id: string): void;
}

const ContextoBandeja = createContext<ValorBandeja | null>(null);

/** Inserta o actualiza una publicación en una lista, manteniendo el orden de las más recientes primero. */
function fusionar(lista: Publicacion[], nueva: Publicacion): Publicacion[] {
  const sinLaAntigua = lista.filter((p) => p.id !== nueva.id);
  const existente = lista.find((p) => p.id === nueva.id);
  // Si ya teníamos una versión MÁS reciente (p. ej. por un evento previo), no se retrocede.
  if (existente && existente.version > nueva.version) return lista;
  return [...sinLaAntigua, nueva].sort((a, b) => Date.parse(b.creadaEn) - Date.parse(a.creadaEn));
}

export function ProveedorBandeja({ children }: { children: ReactNode }) {
  const datos = useDatos();
  const [publicaciones, setPublicaciones] = useState<Publicacion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<unknown>(false);
  const [avisos, setAvisos] = useState<AvisosBandeja | null>(null);
  // Cada vez que cambia este número, se vuelve a cargar la lista.
  const [recarga, setRecarga] = useState(0);

  // Carga (y recarga) de la lista y de los avisos.
  useEffect(() => {
    let activo = true;
    Promise.all([datos.bandeja.listar(), datos.bandeja.avisos()])
      .then(([lista, av]) => {
        if (!activo) return;
        setPublicaciones(lista);
        setAvisos(av);
        setError(false);
        setCargando(false);
      })
      .catch((err) => {
        if (!activo) return;
        setError(err);
        setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [datos, recarga]);

  // Tiempo real: cada evento actualiza la lista sin recargarla entera.
  useEffect(
    () =>
      datos.bandeja.suscribir((evento) =>
        setPublicaciones((lista) =>
          evento.tipo === "job.deleted"
            ? lista.filter((p) => p.id !== evento.publicacion.id)
            : fusionar(lista, evento.publicacion),
        ),
      ),
    [datos],
  );

  const recargar = useCallback(() => {
    setCargando(true);
    setRecarga((n) => n + 1);
  }, []);
  const reemplazar = useCallback(
    (p: Publicacion) => setPublicaciones((lista) => fusionar(lista, p)),
    [],
  );

  const quitar = useCallback(
    (id: string) => setPublicaciones((lista) => lista.filter((p) => p.id !== id)),
    [],
  );

  const valor = useMemo(
    () => ({ publicaciones, cargando, error, avisos, recargar, reemplazar, quitar }),
    [publicaciones, cargando, error, avisos, recargar, reemplazar, quitar],
  );
  return <ContextoBandeja.Provider value={valor}>{children}</ContextoBandeja.Provider>;
}

/** Acceso a la bandeja desde cualquier componente del panel. */
export function useBandeja(): ValorBandeja {
  const contexto = useContext(ContextoBandeja);
  if (!contexto) throw new Error("useBandeja debe usarse dentro de <ProveedorBandeja>");
  return contexto;
}
