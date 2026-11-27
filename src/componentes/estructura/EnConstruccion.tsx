"use client";

/**
 * Pantalla provisional para las rutas que se construyen en fases posteriores del plan
 * (doc 25). Mantiene el marco visual (preferencias y pie legal) y evita errores 404.
 * Se sustituye por la pantalla real en la fase indicada.
 */
import Link from "next/link";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { useTexto } from "@/i18n/proveedor";
import type { ClaveTexto } from "@/i18n/es";

interface Props {
  /** Clave del texto que sirve de título de la pantalla. */
  tituloClave: ClaveTexto;
  /** Fase del plan en la que se construye (p. ej. «FE-2»). */
  fase: string;
}

export function EnConstruccion({ tituloClave, fase }: Props) {
  const t = useTexto();
  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login">
        <Marca />
        <h1 className="login-titulo">{t(tituloClave)}</h1>
        <p className="muted small login-sub">{t("feSoon", { fase })}</p>
        <p className="small login-enlace">
          <Link href="/login">{t("regBack")}</Link>
        </p>
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
