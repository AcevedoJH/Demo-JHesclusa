"use client";

/**
 * Shared state of the inbox: the publication list is loaded ONCE and used by the
 * inbox, the history and the sidebar counter. It is kept up to date with the data source's real-time
 * events (on the real server they arrive over SSE).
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
import { useSeccionesOpcional } from "@/componentes/panel/ProveedorSecciones";
import { useDatos } from "@/datos/fuente";
import type { AvisosBandeja, Publicacion } from "@/datos/tipos";

interface ValorBandeja {
  publicaciones: Publicacion[];
  cargando: boolean;
  /** true if the initial load failed. */
  error: unknown;
  avisos: AvisosBandeja | null;
  recargar(): void;
  /** Replaces (or adds) a publication with the latest version. */
  reemplazar(publicacion: Publicacion): void;
  /** Removes a publication from the list (it was deleted for good). */
  quitar(id: string): void;
}

const ContextoBandeja = createContext<ValorBandeja | null>(null);

/** Inserts or updates a publication in a list, keeping the order with the most recent first. */
function fusionar(lista: Publicacion[], nueva: Publicacion): Publicacion[] {
  const sinLaAntigua = lista.filter((p) => p.id !== nueva.id);
  const existente = lista.find((p) => p.id === nueva.id);
  // If we already had a MORE recent version (e.g. from a previous event), it does not go back.
  if (existente && existente.version > nueva.version) return lista;
  return [...sinLaAntigua, nueva].sort((a, b) => Date.parse(b.creadaEn) - Date.parse(a.creadaEn));
}

export function ProveedorBandeja({ children }: { children: ReactNode }) {
  const datos = useDatos();
  // Server chosen in the "Social networks" selector. If there is no sections provider (tests or
  // screens without a menu), the inbox works as before, with the server the data source decides.
  const secciones = useSeccionesOpcional();
  const idServidor = secciones?.elegido("social")?.id ?? null;
  const recargarSecciones = secciones?.recargar;
  // Until it is known which server it is (first load of the sections) nothing is requested: so the inbox of
  // one server is not loaded only to be swapped for another immediately.
  const esperandoSecciones = secciones !== null && secciones.cargando;
  const [publicaciones, setPublicaciones] = useState<Publicacion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<unknown>(false);
  const [avisos, setAvisos] = useState<AvisosBandeja | null>(null);
  // Each time this number changes, the list is loaded again.
  const [recarga, setRecarga] = useState(0);

  // Loading (and reloading) of the list and notices. On changing server in the selector the list is emptied
  // (so the previous one's publications are not shown for a moment) and the new one's is loaded.
  useEffect(() => {
    if (esperandoSecciones) return;
    let activo = true;
    if (idServidor) datos.bandeja.usarServidor(idServidor);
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
  }, [datos, recarga, idServidor, esperandoSecciones]);

  // On changing server the previous list stops being valid: it is emptied while the new one arrives.
  const [servidorVisto, setServidorVisto] = useState(idServidor);
  if (idServidor !== servidorVisto) {
    setServidorVisto(idServidor);
    setPublicaciones([]);
    setCargando(true);
  }

  // Real time: each event updates the list without reloading it entirely. The channel brings the events of ALL
  // servers with a queue; here only those of the chosen server are applied, and the others only refresh the menu
  // counters (which are those of the other queues).
  useEffect(
    () =>
      datos.bandeja.suscribir((evento) => {
        const de = evento.publicacion.servidorId;
        if (idServidor && de && de !== idServidor) {
          recargarSecciones?.();
          return;
        }
        setPublicaciones((lista) =>
          evento.tipo === "job.deleted"
            ? lista.filter((p) => p.id !== evento.publicacion.id)
            : fusionar(lista, evento.publicacion),
        );
      }),
    [datos, idServidor, recargarSecciones],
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

/** Access to the inbox from any panel component. */
export function useBandeja(): ValorBandeja {
  const contexto = useContext(ContextoBandeja);
  if (!contexto) throw new Error("useBandeja debe usarse dentro de <ProveedorBandeja>");
  return contexto;
}
