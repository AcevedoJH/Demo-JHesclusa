"use client";

/**
 * Proveedor del buzón de avisos (BE-9, ADR-032). Ya NO decide qué avisos hay: eso lo hace el servidor (o, en la
 * demo, la fuente de ejemplo). Este proveedor solo:
 *   1. pide la lista (`avisos.listar()`) al entrar, al cambiar de pantalla y al volver a la pestaña;
 *   2. escucha el tiempo real (`avisos.suscribir`): un aviso nuevo, cambiado o resuelto se refleja al instante;
 *   3. lleva la cuenta de cuáles están sin ver y gestiona «abrir el buzón» (marcar vistos) y «descartar»;
 *   4. enciende el destello de la campana unos segundos cuando llega algo sin ver.
 *
 * «Optimista»: al marcar vistos o descartar, la pantalla se actualiza YA y la petición va detrás (si falla, se
 * vuelve a pedir la lista para quedar como el servidor).
 *
 * El destello es CORTO y se apaga solo (accesibilidad, WCAG 2.2.2: nada que se mueva más de 5 s sin poder
 * pararlo). Con «reducir movimiento» el CSS ni siquiera lo anima.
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

/** Cuánto dura el destello y cada cuánto se repite como recordatorio mientras haya avisos sin ver. */
const DURACION_DESTELLO_MS = 4000;
const RECORDATORIO_MS = 5 * 60_000;
const ORDEN = { critical: 0, warn: 1, info: 2 } as const;

const ordenar = (l: AvisoBuzon[]) => [...l].sort((a, b) => ORDEN[a.severidad] - ORDEN[b.severidad]);

/** Aplica un cambio de tiempo real a la lista (creado/actualizado: sustituye o añade; resuelto: quita). */
function aplicar(lista: AvisoBuzon[], e: EventoAvisos): AvisoBuzon[] {
  if (e.tipo === "resuelto") return lista.filter((a) => a.id !== e.id);
  const resto = lista.filter((a) => a.id !== e.aviso.id);
  return ordenar([...resto, e.aviso]);
}

interface ValorAvisos {
  avisos: AvisoBuzon[];
  sinVer: number;
  destello: boolean;
  /** `true` si el aviso estaba sin ver al abrir el buzón (se resalta mientras el panel siga abierto). */
  esNuevo(id: string): boolean;
  marcarVistos(): void;
  descartar(id: string): void;
}

const ContextoAvisos = createContext<ValorAvisos | null>(null);

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const datos = useDatos();
  const ruta = usePathname();
  const [avisos, setAvisos] = useState<AvisoBuzon[]>([]);

  // 1) Pedir la lista: al entrar, al cambiar de pantalla (así se nota enseguida que activaste el 2FA, etc.) y
  //    al volver a la pestaña.
  const [recarga, setRecarga] = useState(0);
  useEffect(() => {
    let activo = true;
    datos.avisos
      .listar()
      .then((l) => activo && setAvisos(ordenar(l)))
      .catch(() => undefined); // sin buzón no pasa nada grave: la campana queda como estaba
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

  // 2) Tiempo real.
  useEffect(() => datos.avisos.suscribir((e) => setAvisos((l) => aplicar(l, e))), [datos]);

  const sinVer = avisos.filter((a) => !a.visto).length;

  // 3) Destello acotado: se enciende al subir el número de avisos sin ver (comparando «al pintar», sin efectos)
  //    y se APAGA solo con un temporizador; además, un recordatorio cada pocos minutos.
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

  // Ids que estaban sin ver cuando se abrió la campana: se resaltan mientras la lista siga abierta.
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
