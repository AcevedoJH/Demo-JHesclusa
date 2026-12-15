"use client";

/**
 * Ajustes → Preferencias: lo que cada persona elige sobre cómo funciona su panel (papelera,
 * confirmaciones…). Es la página que irá creciendo con nuevas opciones, por eso está aparte de la
 * cuenta y de los tokens (pedido del titular, 2026-11-29).
 */
import { AjustesAccesibilidad } from "./AjustesAccesibilidad";
import { AjustesBandeja } from "./AjustesBandeja";
import { AjustesAvisos } from "./AjustesAvisos";
import { AjustesConfirmaciones } from "./AjustesConfirmaciones";
import { AjustesHora } from "./AjustesHora";
import { AjustesIdiomaNotificaciones } from "./AjustesIdiomaNotificaciones";
import { AjustesPapelera } from "./AjustesPapelera";
import { AjustesPausa } from "./AjustesPausa";
import { AjustesTokens } from "./AjustesTokens";

export function PaginaPreferencias() {
  return (
    <section>
      <AjustesIdiomaNotificaciones />
      <AjustesHora />
      <AjustesAccesibilidad />
      <AjustesBandeja />
      <AjustesPausa />
      {/* Ancla: el aviso amarillo de «servidor caído» enlaza aquí (/settings/preferences#avisos). */}
      <div id="avisos" style={{ scrollMarginTop: 16 }}>
        <AjustesAvisos />
      </div>
      <AjustesTokens />
      <AjustesPapelera />
      <AjustesConfirmaciones />
    </section>
  );
}
