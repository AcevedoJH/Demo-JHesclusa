"use client";

/**
 * Ajustes → Preferencias: lo que cada persona elige sobre cómo funciona su panel (papelera,
 * confirmaciones…). Es la página que irá creciendo con nuevas opciones, por eso está aparte de la
 * cuenta y de los tokens (pedido del titular, 2026-11-29).
 */
import { AjustesAvisos } from "./AjustesAvisos";
import { AjustesConfirmaciones } from "./AjustesConfirmaciones";
import { AjustesHora } from "./AjustesHora";
import { AjustesIdiomaNotificaciones } from "./AjustesIdiomaNotificaciones";
import { AjustesPapelera } from "./AjustesPapelera";

export function PaginaPreferencias() {
  return (
    <section>
      <AjustesIdiomaNotificaciones />
      <AjustesHora />
      <AjustesAvisos />
      <AjustesPapelera />
      <AjustesConfirmaciones />
    </section>
  );
}
