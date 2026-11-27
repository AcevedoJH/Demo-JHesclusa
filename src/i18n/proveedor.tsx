"use client";

/**
 * Proveedor de preferencias: reúne el IDIOMA y el TEMA y los ofrece a toda la
 * aplicación mediante un «contexto» de React (así cualquier componente puede
 * pedirlos con useTexto() sin pasárselos de padre a hijo).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { es, type ClaveTexto } from "./es";
import { en } from "./en";
import {
  CLAVE_IDIOMA,
  CLAVE_TEMA,
  aplicarTema,
  guardarAlmacen,
  leerAlmacen,
  normalizarIdioma,
  normalizarTema,
  type Idioma,
  type Tema,
} from "@/lib/preferencias";

/** Diccionarios por idioma. */
const DICCIONARIOS: Record<Idioma, Record<ClaveTexto, string>> = { es, en };

/** Variables que se pueden insertar en un texto: t("agoS", { n: 12 }). */
export type Variables = Record<string, string | number>;

/**
 * Traduce una clave a un idioma y rellena los huecos «{nombre}».
 * Función pura (sin React) para poder probarla fácilmente.
 */
export function traducir(idioma: Idioma, clave: ClaveTexto, variables?: Variables): string {
  let texto: string = DICCIONARIOS[idioma][clave] ?? es[clave] ?? clave;
  if (variables) {
    for (const [nombre, valor] of Object.entries(variables)) {
      texto = texto.replaceAll(`{${nombre}}`, String(valor));
    }
  }
  return texto;
}

/** Lo que ofrece el contexto a los componentes. */
interface ValorPreferencias {
  idioma: Idioma;
  tema: Tema;
  setIdioma: (idioma: Idioma) => void;
  setTema: (tema: Tema) => void;
  /** Traduce una clave usando el idioma actual. */
  t: (clave: ClaveTexto, variables?: Variables) => string;
}

const ContextoPreferencias = createContext<ValorPreferencias | null>(null);

// useLayoutEffect solo existe en el navegador; en el servidor usamos useEffect para evitar avisos.
const useEfectoTemprano = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function ProveedorPreferencias({ children }: { children: ReactNode }) {
  // En el servidor no se conocen las preferencias del usuario: se empieza con los valores
  // por defecto y se corrigen al montar (ver abajo).
  const [idioma, setIdiomaEstado] = useState<Idioma>("es");
  const [tema, setTemaEstado] = useState<Tema>("system");

  // Al montar: leer lo guardado y mostrar la página (estaba oculta para evitar
  // que se vea un instante el idioma equivocado; ver app.css, «data-listo»).
  useEfectoTemprano(() => {
    setIdiomaEstado(normalizarIdioma(leerAlmacen(CLAVE_IDIOMA)));
    setTemaEstado(normalizarTema(leerAlmacen(CLAVE_TEMA)));
    document.documentElement.setAttribute("data-listo", "true");
  }, []);

  const setIdioma = useCallback((nuevo: Idioma) => {
    setIdiomaEstado(nuevo);
    guardarAlmacen(CLAVE_IDIOMA, nuevo);
    document.documentElement.lang = nuevo; // el lector de pantalla usa este atributo
  }, []);

  const setTema = useCallback((nuevo: Tema) => {
    setTemaEstado(nuevo);
    guardarAlmacen(CLAVE_TEMA, nuevo);
    aplicarTema(nuevo);
  }, []);

  const valor = useMemo<ValorPreferencias>(
    () => ({
      idioma,
      tema,
      setIdioma,
      setTema,
      t: (clave, variables) => traducir(idioma, clave, variables),
    }),
    [idioma, tema, setIdioma, setTema],
  );

  return <ContextoPreferencias.Provider value={valor}>{children}</ContextoPreferencias.Provider>;
}

/** Acceso a idioma, tema y traducciones desde cualquier componente de cliente. */
export function usePreferencias(): ValorPreferencias {
  const contexto = useContext(ContextoPreferencias);
  if (!contexto) throw new Error("usePreferencias debe usarse dentro de <ProveedorPreferencias>");
  return contexto;
}

/** Atajo cuando solo hace falta traducir: const t = useTexto(); t("login")… */
export function useTexto() {
  return usePreferencias().t;
}
