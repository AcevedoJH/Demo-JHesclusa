/**
 * Vuelta del proveedor (BE-15): el servidor redirige al navegador a /login, /register o /settings/account con
 * `?social=<código>`. Aquí se lee ese código UNA vez, se quita de la barra de direcciones (para que recargar la página
 * no repita el mensaje) y se traduce a un texto de la interfaz. El código nunca lleva datos de la persona.
 */
"use client";

import { useEffect, useState } from "react";
import type { ClaveTexto } from "@/i18n/es";
import { PROVEEDORES_SOCIALES, type ProveedorSocial } from "@/datos/tipos";

/** Mensaje de cada código de error o de resultado (los ids de proveedor se tratan aparte: son del registro). */
const MENSAJES: Record<string, { tipo: "err" | "info" | "ok"; clave: ClaveTexto }> = {
  sin_cuenta: { tipo: "err", clave: "socialMsgNoAccount" },
  usa_contrasena: { tipo: "err", clave: "socialMsgUsePassword" },
  ya_vinculada: { tipo: "info", clave: "socialMsgAlreadyLinked" },
  estado_invalido: { tipo: "err", clave: "socialMsgBadState" },
  cancelado: { tipo: "info", clave: "socialMsgCancelled" },
  error: { tipo: "err", clave: "socialMsgError" },
  demasiados: { tipo: "err", clave: "socialMsgTooMany" },
  sin_correo: { tipo: "err", clave: "socialMsgNoEmail" },
  sesion: { tipo: "err", clave: "socialMsgSession" },
  otra_cuenta: { tipo: "err", clave: "socialMsgOtherAccount" },
  ya_tiene_proveedor: { tipo: "err", clave: "socialMsgHasProvider" },
  vinculada: { tipo: "ok", clave: "socialMsgLinked" },
};

export interface MensajeSocial {
  tipo: "err" | "info" | "ok";
  clave: ClaveTexto;
}

/** El mensaje que corresponde a un código, o `null` si no es uno conocido (se ignora). */
export function mensajeSocial(codigo: string | null): MensajeSocial | null {
  return codigo !== null ? (MENSAJES[codigo] ?? null) : null;
}

/** ¿El código es el id de un proveedor? (Así vuelve el servidor tras identificar a alguien que se va a registrar.) */
export function esProveedorSocial(codigo: string | null): codigo is ProveedorSocial {
  return codigo !== null && (PROVEEDORES_SOCIALES as readonly string[]).includes(codigo);
}

/** Lee `?social=` al abrir la pantalla, lo quita de la dirección y lo devuelve (`null` si no había). */
export function useRetornoSocial(): string | null {
  const [codigo, setCodigo] = useState<string | null>(null);
  useEffect(() => {
    // Se lee DESPUÉS de hidratar: en el servidor no hay dirección del navegador y el HTML debe coincidir.
    const p = new URLSearchParams(window.location.search);
    const valor = p.get("social");
    if (valor === null) return;
    p.delete("social");
    const resto = p.toString();
    window.history.replaceState(null, "", window.location.pathname + (resto ? `?${resto}` : ""));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura única tras hidratar (ver arriba)
    setCodigo(valor);
  }, []);
  return codigo;
}
