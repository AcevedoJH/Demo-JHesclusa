"use client";

/**
 * Secciones del menú (BE-8, ADR-029 y ADR-030).
 *
 * Idea en una frase: el menú lateral ya no tiene «Bandeja» fija; tiene UNA sección por categoría de servidor
 * (Redes sociales, Correo…), y solo aparece si la persona tiene en ella algún servidor conectado.
 *
 * Este proveedor hace tres cosas, y el resto del panel solo tiene que preguntarle:
 *   1. Carga las secciones del servidor (`GET /sections`) y las vuelve a pedir cuando algo puede haber cambiado
 *      (al volver a la pestaña, o cuando una pantalla llama a `recargar`: conectar, desconectar, eliminar…).
 *   2. Recuerda qué servidor eligió la persona en cada sección (el «selector de arriba», ADR-030).
 *   3. Resuelve cuál es el servidor elegido: el recordado si todavía existe y, si no, el primero de la lista.
 *
 * «Recordar» usa el almacenamiento del navegador (localStorage): es una comodidad de ESTE navegador, no un dato
 * de la cuenta, así que el servidor recordado no pasa por el servidor. Lo que sí es de la cuenta es SI se recuerda
 * (`preferences.inbox.remember_server`, por defecto sí): apagado, cada visita empieza por el primer servidor.
 *
 * Servidor favorito (punto 13, 2026-12-16): también es de la cuenta (`preferences.inbox.favorite_server`). Si está en
 * la sección, es con el que se abre en cada visita (por encima de lo recordado; lo elegido en esta visita manda sobre
 * todo). Si ya no existe o no está en esa sección, se ignora sin más.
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
import type { SeccionServidores, ServidorDeSeccion } from "@/datos/tipos";
import type { CategoriaServidor } from "@/lib/categoriasServidor";
import { claveServidorElegido, guardarAlmacen, leerAlmacen } from "@/lib/preferencias";

interface ValorSecciones {
  /** Secciones con servidores conectados, en el orden fijo de las categorías. */
  secciones: SeccionServidores[];
  /** `true` hasta que llega la primera respuesta. */
  cargando: boolean;
  /** El servidor elegido en una categoría (o `null` si esa sección no existe). */
  elegido(categoria: CategoriaServidor): ServidorDeSeccion | null;
  /** Id del servidor favorito de la cuenta, o `null`. */
  favorito: string | null;
  /** Marca (o quita con `null`) el servidor favorito en la cuenta. Falla si no se puede guardar. */
  marcarFavorito(idServidor: string | null): Promise<void>;
  /** Cambia el servidor de una sección y lo recuerda en este navegador. */
  elegir(categoria: CategoriaServidor, idServidor: string): void;
  /** Vuelve a pedir las secciones (tras conectar, desconectar, añadir o eliminar un servidor). */
  recargar(): void;
}

const ContextoSecciones = createContext<ValorSecciones | null>(null);

export function ProveedorSecciones({ children }: { children: ReactNode }) {
  const datos = useDatos();
  const [secciones, setSecciones] = useState<SeccionServidores[]>([]);
  const [cargando, setCargando] = useState(true);
  // Lo que la persona eligió en esta visita: { social: "id-del-servidor" }. Lo guardado de visitas anteriores
  // se lee bajo demanda en `elegido`, así no hace falta leer el almacenamiento antes de tiempo.
  const [elecciones, setElecciones] = useState<Partial<Record<CategoriaServidor, string>>>({});
  // Cada vez que cambia este número se vuelven a pedir las secciones.
  const [recarga, setRecarga] = useState(0);
  // ¿Recordar el último servidor elegido? Es una preferencia de la cuenta (Preferencias → Bandeja, punto 8).
  const [recordar, setRecordar] = useState(true);
  const [favorito, setFavorito] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => {
        if (!activo) return;
        setRecordar(a.bandeja.recordarServidor);
        setFavorito(a.bandeja.servidorFavorito);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos, recarga]);

  useEffect(() => {
    let activo = true;
    datos.servidores
      .secciones()
      .then((lista) => {
        if (!activo) return;
        setSecciones(lista);
        setCargando(false);
      })
      // Si falla (sin red, por ejemplo) se conserva lo que había: el menú no debe vaciarse por un fallo puntual.
      .catch(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [datos, recarga]);

  // Al volver a la pestaña se refrescan: así se ven los cambios hechos desde otro dispositivo o por el agente.
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === "visible") setRecarga((n) => n + 1);
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, []);

  const recargar = useCallback(() => setRecarga((n) => n + 1), []);

  const elegir = useCallback(
    (categoria: CategoriaServidor, idServidor: string) => {
      setElecciones((e) => ({ ...e, [categoria]: idServidor }));
      if (recordar) guardarAlmacen(claveServidorElegido(categoria), idServidor);
    },
    [recordar],
  );

  const marcarFavorito = useCallback(
    async (idServidor: string | null) => {
      const g = await datos.ajustes.guardar({ bandeja: { servidorFavorito: idServidor } });
      setFavorito(g.bandeja.servidorFavorito);
    },
    [datos],
  );

  const elegido = useCallback(
    (categoria: CategoriaServidor): ServidorDeSeccion | null => {
      const seccion = secciones.find((s) => s.categoria === categoria);
      if (!seccion) return null;
      // Orden de preferencia: lo elegido en esta visita → el favorito (si está en la sección) → lo recordado → el
      // primero de la lista (ADR-030, punto 4; favorito: punto 13).
      const delFavorito = seccion.servidores.find((s) => s.id === favorito)?.id ?? null;
      const candidato =
        elecciones[categoria] ??
        delFavorito ??
        (recordar ? leerAlmacen(claveServidorElegido(categoria)) : null);
      return seccion.servidores.find((s) => s.id === candidato) ?? seccion.servidores[0] ?? null;
    },
    [secciones, elecciones, recordar, favorito],
  );

  const valor = useMemo(
    () => ({ secciones, cargando, elegido, elegir, recargar, favorito, marcarFavorito }),
    [secciones, cargando, elegido, elegir, recargar, favorito, marcarFavorito],
  );
  return <ContextoSecciones.Provider value={valor}>{children}</ContextoSecciones.Provider>;
}

/** Acceso a las secciones desde cualquier componente del panel. */
export function useSecciones(): ValorSecciones {
  const contexto = useContext(ContextoSecciones);
  if (!contexto) throw new Error("useSecciones debe usarse dentro de <ProveedorSecciones>");
  return contexto;
}

/**
 * Igual que `useSecciones`, pero devuelve `null` si no hay proveedor. Lo usa la bandeja para funcionar también
 * sola (en pruebas y en pantallas sin menú), como hacía antes de que existieran las secciones.
 */
export function useSeccionesOpcional(): ValorSecciones | null {
  return useContext(ContextoSecciones);
}

/**
 * Devuelve la función que vuelve a pedir las secciones (o una que no hace nada si no hay proveedor). Se llama
 * después de cualquier cambio que pueda alterar el menú: conectar, desconectar, añadir, eliminar o cambiar la
 * categoría de un servidor.
 */
export function useRecargarSecciones(): () => void {
  const secciones = useContext(ContextoSecciones);
  return secciones ? secciones.recargar : () => undefined;
}
