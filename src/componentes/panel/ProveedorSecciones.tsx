"use client";

/**
 * Menu sections.
 *
 * Idea in one sentence: the sidebar no longer has a fixed "Inbox"; it has ONE section per server category
 * (Social networks, Email…), and it only appears if the person has some connected server in it.
 *
 * This provider does three things, and the rest of the panel only has to ask it:
 *   1. It loads the sections from the server (`GET /sections`) and asks again when something may have changed
 *      (on returning to the tab, or when a screen calls `recargar`: connect, disconnect, delete…).
 *   2. It remembers which server the person chose in each section (the "selector at the top").
 *   3. It resolves which server is chosen: the remembered one if it still exists and, if not, the first on the list.
 *
 * "Remembering" uses browser storage (localStorage): it is a convenience of THIS browser, not account
 * data, so the remembered server does not go through the server. What does belong to the account is WHETHER it is remembered
 * (`preferences.inbox.remember_server`, yes by default): off, each visit starts with the first server.
 *
 * Favourite server: it also belongs to the account (`preferences.inbox.favorite_server`). If it is in
 * the section, it is the one opened on each visit (above what is remembered; what was chosen in this visit beats
 * everything). If it no longer exists or is not in that section, it is simply ignored.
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
  /** Sections with connected servers, in the fixed order of the categories. */
  secciones: SeccionServidores[];
  /** `true` until the first response arrives. */
  cargando: boolean;
  /** The server chosen in a category (or `null` if that section does not exist). */
  elegido(categoria: CategoriaServidor): ServidorDeSeccion | null;
  /** Id of the account's favourite server, or `null`. */
  favorito: string | null;
  /** Marks (or removes with `null`) the favourite server on the account. Fails if it cannot be saved. */
  marcarFavorito(idServidor: string | null): Promise<void>;
  /** Changes a section's server and remembers it in this browser. */
  elegir(categoria: CategoriaServidor, idServidor: string): void;
  /** Asks for the sections again (after connecting, disconnecting, adding or deleting a server). */
  recargar(): void;
}

const ContextoSecciones = createContext<ValorSecciones | null>(null);

export function ProveedorSecciones({ children }: { children: ReactNode }) {
  const datos = useDatos();
  const [secciones, setSecciones] = useState<SeccionServidores[]>([]);
  const [cargando, setCargando] = useState(true);
  // What the person chose in this visit: { social: "server-id" }. What was stored from earlier visits
  // is read on demand in `elegido`, so storage need not be read ahead of time.
  const [elecciones, setElecciones] = useState<Partial<Record<CategoriaServidor, string>>>({});
  // Each time this number changes the sections are requested again.
  const [recarga, setRecarga] = useState(0);
  // Remember the last server chosen? It is an account preference (Preferences → Inbox).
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
      // If it fails (no network, for example) what there was is kept: the menu must not empty because of a one-off failure.
      .catch(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [datos, recarga]);

  // On returning to the tab they are refreshed: so changes made from another device or by the agent are seen.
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
      // Order of preference: what was chosen in this visit → the favourite (if in the section) → what is remembered → the
      // first on the list.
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

/** Access to the sections from any panel component. */
export function useSecciones(): ValorSecciones {
  const contexto = useContext(ContextoSecciones);
  if (!contexto) throw new Error("useSecciones debe usarse dentro de <ProveedorSecciones>");
  return contexto;
}

/**
 * Same as `useSecciones`, but it returns `null` if there is no provider. The inbox uses it to work also
 * on its own (in tests and on screens without a menu), as it did before sections existed.
 */
export function useSeccionesOpcional(): ValorSecciones | null {
  return useContext(ContextoSecciones);
}

/**
 * Returns the function that asks for the sections again (or one that does nothing if there is no provider). It is called
 * after any change that may alter the menu: connect, disconnect, add, delete or change a server's
 * category.
 */
export function useRecargarSecciones(): () => void {
  const secciones = useContext(ContextoSecciones);
  return secciones ? secciones.recargar : () => undefined;
}
