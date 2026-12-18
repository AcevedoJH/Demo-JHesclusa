"use client";

/**
 * Notice inbox provider. It no longer decides which notices exist: the server does that (or, in the
 * demo, the sample source). This provider only:
 *   1. asks for the list (`avisos.listar()`) on entering, on changing screen and on returning to the tab;
 *   2. listens to real time (`avisos.suscribir`): a new, changed or resolved notice is reflected instantly;
 *   3. keeps count of which are unseen and handles "open the inbox" (mark seen) and "dismiss";
 *   4. turns on the bell's flash for a few seconds when something unseen arrives.
 *
 * "Optimistic": on marking seen or dismissing, the screen updates NOW and the request follows (if it fails, the
 * list is asked for again to match the server).
 *
 * The flash is SHORT and turns itself off (accessibility, WCAG 2.2.2: nothing that moves for more than 5 s without being able to
 * stop it). With "reduce motion" the CSS does not even animate it.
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
import { usePathname } from "next/navigation";
import { useDatos } from "@/datos/fuente";
import type { AvisoBuzon, EventoAvisos } from "@/datos/tipos";
import { ordenarAvisos } from "@/lib/avisos";

/** How long the flash lasts and how often it repeats as a reminder while there are unseen notices. */
const DURACION_DESTELLO_MS = 4000;
const RECORDATORIO_MS = 5 * 60_000;
const ordenar = (l: AvisoBuzon[]) => ordenarAvisos(l);

/** Applies a real-time change to the list (created/updated: replaces or adds; resolved: removes). */
function aplicar(lista: AvisoBuzon[], e: EventoAvisos): AvisoBuzon[] {
  if (e.tipo === "resuelto") return lista.filter((a) => a.id !== e.id);
  const resto = lista.filter((a) => a.id !== e.aviso.id);
  return ordenar([...resto, e.aviso]);
}

interface ValorAvisos {
  avisos: AvisoBuzon[];
  sinVer: number;
  destello: boolean;
  /** `true` if the notice was unseen when the inbox was opened (highlighted while the panel stays open). */
  esNuevo(id: string): boolean;
  marcarVistos(): void;
  descartar(id: string): void;
}

const ContextoAvisos = createContext<ValorAvisos | null>(null);

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const datos = useDatos();
  const ruta = usePathname();
  const [avisos, setAvisos] = useState<AvisoBuzon[]>([]);

  // 1) Ask for the list: on entering, on changing screen (so it is noticed right away that you enabled 2FA, etc.) and
  //    on returning to the tab.
  const [recarga, setRecarga] = useState(0);
  useEffect(() => {
    let activo = true;
    datos.avisos
      .listar()
      .then((l) => activo && setAvisos(ordenar(l)))
      .catch(() => undefined); // without an inbox nothing serious happens: the bell stays as it was
    return () => {
      activo = false;
    };
  }, [datos, ruta, recarga]);
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === "visible") setRecarga((n) => n + 1);
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, []);

  // 2) Real time.
  useEffect(() => datos.avisos.suscribir((e) => setAvisos((l) => aplicar(l, e))), [datos]);

  const sinVer = avisos.filter((a) => !a.visto).length;

  // 3) Bounded flash: it turns on when the number of unseen notices rises (comparing "at paint", without effects)
  //    and turns OFF by itself with a timer; plus a reminder every few minutes.
  const [destello, setDestello] = useState(false);
  const [anterior, setAnterior] = useState(0);
  if (sinVer !== anterior) {
    setAnterior(sinVer);
    setDestello(sinVer > anterior);
  }
  useEffect(() => {
    if (!destello) return;
    const id = setTimeout(() => setDestello(false), DURACION_DESTELLO_MS);
    return () => clearTimeout(id);
  }, [destello]);
  useEffect(() => {
    if (sinVer === 0) return;
    const id = setInterval(() => setDestello(true), RECORDATORIO_MS);
    return () => clearInterval(id);
  }, [sinVer]);

  // Ids that were unseen when the bell was opened: highlighted while the list stays open.
  const [nuevosAlAbrir, setNuevosAlAbrir] = useState<string[]>([]);

  const marcarVistos = useCallback(() => {
    setNuevosAlAbrir(avisos.filter((a) => !a.visto).map((a) => a.id));
    if (avisos.every((a) => a.visto)) return;
    setAvisos((l) => l.map((a) => ({ ...a, visto: true })));
    setDestello(false);
    datos.avisos.marcarVistos().catch(() => setRecarga((n) => n + 1));
  }, [avisos, datos]);

  const descartar = useCallback(
    (id: string) => {
      setAvisos((l) => l.filter((a) => a.id !== id));
      datos.avisos.descartar(id).catch(() => setRecarga((n) => n + 1));
    },
    [datos],
  );

  const valor = useMemo<ValorAvisos>(
    () => ({
      avisos,
      sinVer,
      destello,
      esNuevo: (id) => nuevosAlAbrir.includes(id),
      marcarVistos,
      descartar,
    }),
    [avisos, sinVer, destello, nuevosAlAbrir, marcarVistos, descartar],
  );
  return <ContextoAvisos.Provider value={valor}>{children}</ContextoAvisos.Provider>;
}

export function useAvisosPanel(): ValorAvisos {
  const v = useContext(ContextoAvisos);
  if (!v) throw new Error("useAvisosPanel debe usarse dentro de ProveedorAvisos");
  return v;
}
