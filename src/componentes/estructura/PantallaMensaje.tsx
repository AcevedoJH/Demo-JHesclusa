"use client";

/**
 * Pantalla sencilla con marca, un título, un texto y botones (404, error inesperado…).
 * Mantiene el marco visual de las pantallas de acceso: preferencias y pie legal.
 */
import type { ReactNode } from "react";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";

interface Props {
  titulo: string;
  texto: string;
  /** Botones o enlaces de la parte inferior. */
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
