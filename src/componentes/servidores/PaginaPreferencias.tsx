"use client";

/**
 * Settings → Preferences: what each person chooses about how their panel works (trash,
 * confirmations…). It is the page that will grow with new options, which is why it is apart from
 * the account and the tokens.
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
      {/* Anchor: the yellow "server down" notice links here (/settings/preferences#avisos). */}
      <div id="avisos" style={{ scrollMarginTop: 16 }}>
        <AjustesAvisos />
      </div>
      <AjustesTokens />
      <AjustesPapelera />
      <AjustesConfirmaciones />
    </section>
  );
}
