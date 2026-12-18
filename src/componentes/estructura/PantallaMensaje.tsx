"use client";

/**
 * Simple screen with brand, a title, a text and buttons (404, unexpected error…).
 * It keeps the visual frame of the sign-in screens: preferences and legal footer.
 */
import type { ReactNode } from "react";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";

interface Props {
  titulo: string;
  texto: string;
  /** Buttons or links at the bottom. */
  acciones?: ReactNode;
}

export function PantallaMensaje({ titulo, texto, acciones }: Props) {
  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login">
        <Marca enlace />
        <h1 className="login-titulo">{titulo}</h1>
        <p className="muted small login-sub">{texto}</p>
        {acciones && <div className="login-enlace small">{acciones}</div>}
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
