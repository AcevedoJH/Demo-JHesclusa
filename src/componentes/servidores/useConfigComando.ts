"use client";

/**
 * Las dos elecciones del comando de «Conectar Claude Code» (sistema operativo y tipo de comando).
 * Se recuerdan en este navegador (nada de esto es secreto) para que la ficha del servidor copie lo mismo que se
 * eligió en «Tokens y conexión». La primera vez el sistema se adivina por el navegador.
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
 * Nombres antiguos (prefijo «jh-», que no era intencionado: el resto del almacenamiento usa «jah-»). Se migran al
 * leer para que nadie pierda su elección; cuando pase tiempo suficiente, esta tabla y su uso se pueden borrar.
 */
const CLAVES_ANTIGUAS: Record<string, string> = {
  [CLAVE_SO]: "jh-cc-sistema",
  [CLAVE_MODO]: "jh-cc-modo",
};

/** Copia en memoria: si el navegador bloquea el almacenamiento, la elección vale al menos mientras dure la visita. */
const memoria = new Map<string, string>();

function leer(clave: string): string | null {
  try {
    const actual = localStorage.getItem(clave);
    if (actual !== null) return actual;
    // Migración: si solo existe el nombre antiguo, se copia al nuevo y se borra el viejo.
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
    /* sin almacenamiento: queda solo en memoria */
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

/** «sistema|modo» como texto: así React compara por valor y no se vuelve a pintar sin motivo. */
function instantanea(): string {
  const so = leer(CLAVE_SO);
  const m = leer(CLAVE_MODO);
  const sistema = esSistema(so) ? so : sistemaDetectado(navigator.userAgent);
  return `${sistema}|${esModo(m) ? m : OPCIONES_POR_DEFECTO.modo}`;
}

/** En el servidor (y al hidratar) no hay navegador: valores por defecto. */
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
