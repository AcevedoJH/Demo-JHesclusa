"use client";

/**
 * Theme, language and accessibility ON THE ACCOUNT (Preferences): what is chosen is stored on the account and follows it to any
 * device. It paints nothing; it lives inside the panel (with a session) and does two things:
 *  1. On entering, if the account has a stored theme or language, it applies it (it takes precedence over what this
 *     device had). If nothing is stored, the device's stays and NOTHING is uploaded until the person changes something.
 *  2. When the person changes the theme or language (sidebar selectors), it stores it on the account.
 * Browser storage still exists: it is what the screens without a session (sign-in, public site) use.
 */
import { useEffect, useRef } from "react";
import { useDatos } from "@/datos/fuente";
import { usePreferencias } from "@/i18n/proveedor";
import { fijarAccesibilidad } from "@/lib/accesibilidad";

export function SincronizarAspecto() {
  const datos = useDatos();
  const { tema, idioma, setTema, setIdioma } = usePreferencias();
  // The latest the account knows; `null` while it has not been read (until then nothing is stored).
  const enCuenta = useRef<{ tema: string; idioma: string } | null>(null);
  // Current values, to read them when loading finishes without re-launching the effect.
  const actual = useRef({ tema, idioma });
  useEffect(() => {
    actual.current = { tema, idioma };
  }, [tema, idioma]);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => {
        if (!activo) return;
        // Accessibility: the account's is applied now and stays copied on this device.
        fijarAccesibilidad(a.accesibilidad);
        const t = a.aspecto.tema ?? actual.current.tema;
        const i = a.aspecto.idioma ?? actual.current.idioma;
        enCuenta.current = { tema: t, idioma: i };
        if (t !== actual.current.tema) setTema(t as typeof tema);
        if (i !== actual.current.idioma) setIdioma(i as typeof idioma);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
    // Only on entering: setters are stable and the rest is read from the reference.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos]);

  useEffect(() => {
    const guardado = enCuenta.current;
    if (!guardado) return;
    const cambios: { tema?: typeof tema; idioma?: typeof idioma } = {};
    if (tema !== guardado.tema) cambios.tema = tema;
    if (idioma !== guardado.idioma) cambios.idioma = idioma;
    if (Object.keys(cambios).length === 0) return;
    enCuenta.current = { tema, idioma };
    datos.ajustes.guardar({ aspecto: cambios }).catch(() => undefined);
  }, [tema, idioma, datos]);

  return null;
}
