"use client";

/**
 * The two choices of the "Connect Claude Code" command (operating system and command type).
 * They are remembered in this browser (none of this is secret) so the server's page copies what was
 * chosen in "Tokens and connection". The first time the system is guessed from the browser.
 */
import { useCallback, useSyncExternalStore } from "react";
import {
  esModo,
  esSistema,
  OPCIONES_POR_DEFECTO,
  sistemaDetectado,
  type ModoComando,
  type SistemaOperativo,
} from "@/lib/comandoClaudeCode";

const CLAVE_SO = "jah-cc-sistema";
const CLAVE_MODO = "jah-cc-modo";
/**
 * Old names (prefix "jh-", which was unintended: the rest of storage uses "jah-"). They are migrated on
 * reading so nobody loses their choice; when enough time has passed, this table and its use can be deleted.
 */
const CLAVES_ANTIGUAS: Record<string, string> = {
  [CLAVE_SO]: "jh-cc-sistema",
  [CLAVE_MODO]: "jh-cc-modo",
};

/** In-memory copy: if the browser blocks storage, the choice lasts at least for the visit. */
const memoria = new Map<string, string>();

function leer(clave: string): string | null {
  try {
    const actual = localStorage.getItem(clave);
    if (actual !== null) return actual;
    // Migration: if only the old name exists, it is copied to the new one and the old one is deleted.
    const antigua = CLAVES_ANTIGUAS[clave];
    const valor = antigua ? localStorage.getItem(antigua) : null;
    if (antigua && valor !== null) {
      localStorage.setItem(clave, valor);
      localStorage.removeItem(antigua);
    }
    return valor;
  } catch {
    return memoria.get(clave) ?? null;
  }
}

function guardar(clave: string, valor: string) {
  memoria.set(clave, valor);
  try {
    localStorage.setItem(clave, valor);
  } catch {
    /* no storage: it stays in memory only */
  }
}

const EVENTO = "jah-cc-cambio";

function suscribirse(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
  };
}

/** "system|mode" as text: so React compares by value and does not repaint for no reason. */
function instantanea(): string {
  const so = leer(CLAVE_SO);
  const m = leer(CLAVE_MODO);
  const sistema = esSistema(so) ? so : sistemaDetectado(navigator.userAgent);
  return `${sistema}|${esModo(m) ? m : OPCIONES_POR_DEFECTO.modo}`;
}

/** On the server (and when hydrating) there is no browser: default values. */
const instantaneaServidor = () => `${OPCIONES_POR_DEFECTO.sistema}|${OPCIONES_POR_DEFECTO.modo}`;

export function useConfigComando() {
  const [sistemaTxt, modoTxt] = useSyncExternalStore(
    suscribirse,
    instantanea,
    instantaneaServidor,
  ).split("|");
  const sistema = sistemaTxt as SistemaOperativo;
  const modo = modoTxt as ModoComando;

  const setSistema = useCallback((v: SistemaOperativo) => {
    guardar(CLAVE_SO, v);
    window.dispatchEvent(new Event(EVENTO));
  }, []);
  const setModo = useCallback((v: ModoComando) => {
    guardar(CLAVE_MODO, v);
    window.dispatchEvent(new Event(EVENTO));
  }, []);

  return { sistema, modo, setSistema, setModo };
}
