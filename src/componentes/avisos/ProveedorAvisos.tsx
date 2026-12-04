"use client";

/**
 * Proveedor del buzón de avisos (BE-9, ADR-032). Reúne lo que la interfaz ya sabe —si la cuenta tiene 2FA, lo
 * que dice la bandeja del token de Instagram y qué servidores no responden—, lo convierte en avisos con la
 * lógica de `lib/avisos.ts` y lleva la cuenta de cuáles están vistos o descartados.
 *
 * Qué ofrece al resto de la pantalla:
 *   - `avisos`: la lista visible (sin los descartados).
 *   - `sinVer`: cuántos no se han visto (el numerito rojo de la campana).
 *   - `marcarVistos()`: se llama al abrir la campana.
 *   - `descartar(clave)`: «ya lo sé, no me lo recuerdes» (mientras la condición siga igual).
 *   - `destello`: `true` unos segundos cuando llega un aviso nuevo (y como recordatorio cada pocos minutos).
 *
 * Importante: el destello es CORTO y se apaga solo (accesibilidad, WCAG 2.2.2: nada que se mueva más de 5 s
 * sin poder pararlo). Con «reducir movimiento» el CSS ni siquiera lo anima.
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
import { useBandeja } from "@/componentes/panel/ProveedorBandeja";
import { useSeccionesOpcional } from "@/componentes/panel/ProveedorSecciones";
import { useDatos } from "@/datos/fuente";
import {
  contarSinVer,
  derivarAvisos,
  guardarEstadoAvisos,
  leerEstadoAvisos,
  podarEstado,
  visibles,
  type Aviso,
  type EstadoAvisos,
  type OrigenAviso,
} from "@/lib/avisos";

/** Cuánto dura el destello y cada cuánto se repite como recordatorio mientras haya avisos sin ver. */
const DURACION_DESTELLO_MS = 4000;
const RECORDATORIO_MS = 5 * 60_000;

interface ValorAvisos {
  avisos: Aviso[];
  sinVer: number;
  destello: boolean;
  /** `true` si el aviso se acaba de ver por primera vez (para resaltarlo dentro de la lista). */
  esNuevo(clave: string): boolean;
  marcarVistos(): void;
  descartar(clave: string): void;
}

const ContextoAvisos = createContext<ValorAvisos | null>(null);

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const datos = useDatos();
  const ruta = usePathname();
  const { avisos: deLaBandeja } = useBandeja();
  const secciones = useSeccionesOpcional();

  // 1) ¿Tiene la cuenta 2FA? Se vuelve a mirar al cambiar de pantalla, así el aviso desaparece solo al activarlo.
  const [dosFactores, setDosFactores] = useState<boolean | null>(null);
  useEffect(() => {
    let activo = true;
    datos.cuenta
      .obtener()
      .then((c) => activo && setDosFactores(c.dosFactores))
      .catch(() => activo && setDosFactores(null));
    return () => {
      activo = false;
    };
  }, [datos, ruta]);

  // 2) Lo recordado en este navegador (vistos / descartados). Se lee una sola vez al montar: este proveedor solo
  //    existe con la sesión abierta (en el navegador), así que no hay problema con el renderizado en servidor.
  const [estado, setEstado] = useState<EstadoAvisos>(leerEstadoAvisos);

  // Cada cambio se guarda (guardar es hablar con un sistema externo —el almacenamiento—, justo para lo que sirve un efecto).
  useEffect(() => {
    guardarEstadoAvisos(estado);
  }, [estado]);

  // 3) Avisos activos = lo que se deduce de lo que sabemos ahora mismo.
  const seccionesListas = secciones && !secciones.cargando ? secciones.secciones : null;
  const activos = useMemo(
    () => derivarAvisos({ dosFactores, bandeja: deLaBandeja, secciones: seccionesListas }),
    [dosFactores, deLaBandeja, seccionesListas],
  );

  // 4) Si una condición se resolvió, se olvida lo recordado de ella (si vuelve, avisará como nuevo). Se corrige
  //    «al pintar» (patrón de React para ajustar estado derivado) en vez de en un efecto: así no hay un pintado
  //    intermedio con datos viejos.
  const consultados = new Set<OrigenAviso>();
  if (dosFactores !== null) consultados.add("cuenta");
  if (deLaBandeja !== null) consultados.add("token");
  if (seccionesListas !== null) consultados.add("servidor");
  const podado = podarEstado(estado, activos, consultados);
  if (
    podado.vistos.length !== estado.vistos.length ||
    podado.descartados.length !== estado.descartados.length
  ) {
    setEstado(podado);
  }

  const lista = useMemo(() => visibles(activos, estado), [activos, estado]);
  const sinVer = contarSinVer(activos, estado);

  // 5) Destello acotado: al aparecer avisos nuevos (el número sube) y como recordatorio cada pocos minutos.
  //    Se enciende aquí (al pintar, comparando con el número anterior) y se APAGA solo con un temporizador.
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

  // Claves que estaban sin ver cuando se abrió la campana: se resaltan mientras la lista siga abierta.
  const [nuevosAlAbrir, setNuevosAlAbrir] = useState<string[]>([]);

  const marcarVistos = useCallback(() => {
    const pendientes = lista.filter((a) => !estado.vistos.includes(a.clave)).map((a) => a.clave);
    setNuevosAlAbrir(pendientes);
    if (pendientes.length === 0) return;
    setEstado({ ...estado, vistos: [...estado.vistos, ...pendientes] });
    setDestello(false);
  }, [lista, estado]);

  const descartar = useCallback(
    (clave: string) => {
      setEstado({ ...estado, descartados: [...estado.descartados, clave] });
    },
    [estado],
  );

  const valor = useMemo<ValorAvisos>(
    () => ({
      avisos: lista,
      sinVer,
      destello,
      esNuevo: (clave) => nuevosAlAbrir.includes(clave),
      marcarVistos,
      descartar,
    }),
    [lista, sinVer, destello, nuevosAlAbrir, marcarVistos, descartar],
  );
  return <ContextoAvisos.Provider value={valor}>{children}</ContextoAvisos.Provider>;
}

export function useAvisosPanel(): ValorAvisos {
  const v = useContext(ContextoAvisos);
  if (!v) throw new Error("useAvisosPanel debe usarse dentro de ProveedorAvisos");
  return v;
}
