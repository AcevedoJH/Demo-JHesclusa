"use client";

/**
 * Tema, idioma y accesibilidad EN LA CUENTA (Preferencias, puntos 6 y 7): lo elegido se guarda en la cuenta y la acompaña a cualquier
 * dispositivo. No pinta nada; vive dentro del panel (con sesión) y hace dos cosas:
 *  1. Al entrar, si la cuenta tiene un tema o idioma guardado, lo aplica (manda sobre lo que hubiera en este
 *     dispositivo). Si no tiene nada guardado, se queda lo del dispositivo y NO se sube nada hasta que la persona cambie algo.
 *  2. Cuando la persona cambia el tema o el idioma (selectores de la barra lateral), lo guarda en la cuenta.
 * El almacenamiento del navegador sigue existiendo: es lo que usan las pantallas sin sesión (acceso, sitio público).
 */
import { useEffect, useRef } from "react";
import { useDatos } from "@/datos/fuente";
import { usePreferencias } from "@/i18n/proveedor";
import { fijarAccesibilidad } from "@/lib/accesibilidad";

export function SincronizarAspecto() {
  const datos = useDatos();
  const { tema, idioma, setTema, setIdioma } = usePreferencias();
  // Lo último que sabe la cuenta; `null` mientras no se haya leído (hasta entonces no se guarda nada).
  const enCuenta = useRef<{ tema: string; idioma: string } | null>(null);
  // Valores actuales para leerlos al terminar la carga sin volver a lanzar el efecto.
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
        // Accesibilidad (punto 7): lo de la cuenta se aplica ya y queda copiado en este dispositivo.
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
    // Solo al entrar: los setters son estables y el resto se lee de la referencia.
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
