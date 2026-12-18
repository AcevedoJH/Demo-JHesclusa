/**
 * Return from the provider: the server redirects the browser to /login, /register or /settings/account with
 * `?social=<code>`. Here that code is read ONCE, removed from the address bar (so reloading the page
 * does not repeat the message) and translated into an interface text. The code never carries the person's data.
 */
"use client";

import { useEffect, useState } from "react";
import type { ClaveTexto } from "@/i18n/es";
import { PROVEEDORES_SOCIALES, type ProveedorSocial } from "@/datos/tipos";

/** Message of each error or result code (provider ids are handled separately: they belong to the registry). */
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

/** The message matching a code, or `null` if it is not a known one (it is ignored). */
export function mensajeSocial(codigo: string | null): MensajeSocial | null {
  return codigo !== null ? (MENSAJES[codigo] ?? null) : null;
}

/** Is the code a provider id? (This is how the server returns after identifying someone who is going to sign up.) */
export function esProveedorSocial(codigo: string | null): codigo is ProveedorSocial {
  return codigo !== null && (PROVEEDORES_SOCIALES as readonly string[]).includes(codigo);
}

/** Reads `?social=` on opening the screen, removes it from the address and returns it (`null` if there was none). */
export function useRetornoSocial(): string | null {
  const [codigo, setCodigo] = useState<string | null>(null);
  useEffect(() => {
    // It is read AFTER hydrating: on the server there is no browser address and the HTML must match.
    const p = new URLSearchParams(window.location.search);
    const valor = p.get("social");
    if (valor === null) return;
    p.delete("social");
    const resto = p.toString();
    window.history.replaceState(null, "", window.location.pathname + (resto ? `?${resto}` : ""));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- single read after hydration (see above)
    setCodigo(valor);
  }, []);
  return codigo;
}
