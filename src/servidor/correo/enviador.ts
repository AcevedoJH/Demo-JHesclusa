/**
 * Email sending of the panel (invitations, verification…). The `EnviadorCorreo` INTERFACE is what the rest of the code works against:
 *
 *  - `EnviadorSinProveedor` sends nothing and says so: `entregado: false`. Whoever uses it must give the
 *    owner another way of getting the message across (e.g., the invitation link, to pass on through another channel).
 *  - `EnviadorWorker` is the real one (through the notice Worker); in the local demo `EnviadorBuzonDemo` keeps messages in a mailbox.
 *    Swapping the sender is done in `arranque.ts`: nothing else changes.
 *
 * A message's text is NEVER logged (it carries links with tokens).
 */
/**
 * Kind of notice: CLOSED list that the notice Worker also knows (`KINDS`). It serves the Worker's
 * limits and statistics; it never changes the content. `service_down` is the notice to a PERSON that their server has been down for a while (normal: it does not use the reserve nor is it owner-only). `server_down` and `emergency` are emergencies: they may use
 * the reserve of the day's last 20 emails.
 */
export type TipoAviso =
  | "verify_email"
  | "invitation"
  | "moderation"
  | "password_reset"
  | "inactivity"
  | "new_device"
  | "report_ack"
  | "server_down"
  | "service_down"
  | "emergency"
  | "quota_warning";

export interface MensajeCorreo {
  para: string;
  asunto: string;
  /** Plain text. It is always sent: it is the HTML's alternative and what clients without formatting show. */
  texto: string;
  /** Formatted version (optional), made with `correoHtml()` from `plantillaHtml.ts`. */
  html?: string;
  /** What kind of notice it is (mandatory: each call must say it). */
  tipo: TipoAviso;
  /** Language of the text; `es` by default (bilingual messages, like the measure notice, go as `es`). */
  idioma?: "es" | "en";
}

export interface EnviadorCorreo {
  /** `entregado: true` only if the provider accepted the message. */
  enviar(mensaje: MensajeCorreo): Promise<{ entregado: boolean }>;
}

export class EnviadorSinProveedor implements EnviadorCorreo {
  async enviar(): Promise<{ entregado: boolean }> {
    return { entregado: false };
  }
}
