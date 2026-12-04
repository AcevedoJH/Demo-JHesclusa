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
import { useSeccionesOpcional } from "@/componentes/panel/ProveedorSecciones";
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
  // Servidor elegido en el selector de «Redes sociales» (ADR-030). Si no hay proveedor de secciones (pruebas o
  // pantallas sin menú), la bandeja funciona como antes, con el servidor que decida la fuente de datos.
  const secciones = useSeccionesOpcional();
  const idServidor = secciones?.elegido("social")?.id ?? null;
  const recargarSecciones = secciones?.recargar;
  // Hasta que no se sabe qué servidor es (primera carga de las secciones) no se pide nada: así no se carga
  // la bandeja de un servidor para cambiarla enseguida por otra.
  const esperandoSecciones = secciones !== null && secciones.cargando;
  const [publicaciones, setPublicaciones] = useState<Publicacion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<unknown>(false);
  const [avisos, setAvisos] = useState<AvisosBandeja | null>(null);
  // Cada vez que cambia este número, se vuelve a cargar la lista.
  const [recarga, setRecarga] = useState(0);

  // Carga (y recarga) de la lista y de los avisos. Al cambiar de servidor en el selector se vacía la lista
  // (para no enseñar un momento las publicaciones del anterior) y se carga la del nuevo.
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

  // Al cambiar de servidor la lista anterior deja de valer: se vacía mientras llega la nueva.
  const [servidorVisto, setServidorVisto] = useState(idServidor);
  if (idServidor !== servidorVisto) {
    setServidorVisto(idServidor);
    setPublicaciones([]);
    setCargando(true);
  }

  // Tiempo real: cada evento actualiza la lista sin recargarla entera. El canal trae los eventos de TODOS los
  // servidores con cola; aquí solo se aplican los del servidor elegido, y los demás solo refrescan los contadores
  // del menú (que son los de las otras colas).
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

/** Acceso a la bandeja desde cualquier componente del panel. */
export function useBandeja(): ValorBandeja {
  const contexto = useContext(ContextoBandeja);
  if (!contexto) throw new Error("useBandeja debe usarse dentro de <ProveedorBandeja>");
  return contexto;
}
