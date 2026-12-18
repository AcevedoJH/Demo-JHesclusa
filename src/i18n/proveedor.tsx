"use client";

/**
 * Preferences provider: gathers the LANGUAGE and the THEME and offers them to the whole
 * application through a React "context" (so any component can
 * ask for them with useTexto() without passing them from parent to child).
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

/** Dictionaries by language. */
const DICCIONARIOS: Record<Idioma, Record<ClaveTexto, string>> = { es, en };

/** Variables that can be inserted in a text: t("agoS", { n: 12 }). */
export type Variables = Record<string, string | number>;

/**
 * Translates a key to a language and fills in the "{name}" placeholders.
 * Pure function (no React) so it is easy to test.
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

/** What the context offers to components. */
interface ValorPreferencias {
  idioma: Idioma;
  tema: Tema;
  setIdioma: (idioma: Idioma) => void;
  setTema: (tema: Tema) => void;
  /** Translates a key using the current language. */
  t: (clave: ClaveTexto, variables?: Variables) => string;
}

const ContextoPreferencias = createContext<ValorPreferencias | null>(null);

// useLayoutEffect exists only in the browser; on the server we use useEffect to avoid warnings.
const useEfectoTemprano = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function ProveedorPreferencias({ children }: { children: ReactNode }) {
  // The server does not know the user's preferences: it starts with the default
  // values and they are corrected on mounting (see below).
  const [idioma, setIdiomaEstado] = useState<Idioma>("es");
  const [tema, setTemaEstado] = useState<Tema>("system");

  // On mounting: read what is stored and show the page (it was hidden to avoid
  // a flash of the wrong language; see app.css, "data-listo").
  useEfectoTemprano(() => {
    setIdiomaEstado(normalizarIdioma(leerAlmacen(CLAVE_IDIOMA)));
    setTemaEstado(normalizarTema(leerAlmacen(CLAVE_TEMA)));
    document.documentElement.setAttribute("data-listo", "true");
  }, []);

  const setIdioma = useCallback((nuevo: Idioma) => {
    setIdiomaEstado(nuevo);
    guardarAlmacen(CLAVE_IDIOMA, nuevo);
    document.documentElement.lang = nuevo; // the screen reader uses this attribute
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

/** Access to language, theme and translations from any client component. */
export function usePreferencias(): ValorPreferencias {
  const contexto = useContext(ContextoPreferencias);
  if (!contexto) throw new Error("usePreferencias debe usarse dentro de <ProveedorPreferencias>");
  return contexto;
}

/** Shortcut when only translating is needed: const t = useTexto(); t("login")… */
export function useTexto() {
  return usePreferencias().t;
}
