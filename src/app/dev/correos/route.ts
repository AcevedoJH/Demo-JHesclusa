/**
 * LOCAL DEMO ONLY: the mailbox (every message the server would have mailed) and the current 2FA codes of the
 * fake privileged accounts. Outside demo mode this route does not exist (404).
 * It is a plain HTML route (not a page) so it does not depend on the app's session providers.
 */
import { connection } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { correosDelBuzon } from "@/servidor/demo/buzon";
import { carpetaDatosDemo, esModoDemo } from "@/servidor/demo/modo";
import { CLAVE_DEMO } from "@/servidor/demo/sembrado";
import { codigoTotp, segundosRestantes } from "@/servidor/demo/totp";

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function leerSemillas(): Promise<Record<string, string>> {
  try {
    return JSON.parse(await readFile(join(carpetaDatosDemo(), "totp.json"), "utf8"));
  } catch {
    return {};
  }
}

export async function GET(): Promise<Response> {
  await connection(); // always rendered on request: the content changes every second
  if (!esModoDemo()) return new Response("Not found", { status: 404 });
  const semillas = await leerSemillas();
  const cuentas = Object.entries(semillas)
    .map(
      ([correo, semilla]) =>
        `<li><code>${esc(correo)}</code> → <b style="font-size:1.2em">${codigoTotp(semilla)}</b></li>`,
    )
    .join("");
  const lista = correosDelBuzon();
  const correos = lista
    .map(
      (c) => `<article>
  <div><b>${esc(c.asunto)}</b> <small>(${esc(c.tipo)})</small></div>
  <div><small>To: ${esc(c.para)} · ${esc(c.recibidoEn)}</small></div>
  <pre>${esc(c.texto)}</pre>
</article>`,
    )
    .join("");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Demo mailbox</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:system-ui;max-width:820px;margin:0 auto;padding:24px 16px;line-height:1.5}
article{border:1px solid #8884;border-radius:8px;padding:12px;margin:12px 0}
pre{white-space:pre-wrap;word-break:break-word}</style></head><body>
<h1>Demo mailbox</h1>
<p>Nothing is ever sent: every message the server would mail appears here. Reload to refresh.</p>
<h2>Demo accounts</h2>
<p>Password for all of them: <code>${esc(CLAVE_DEMO)}</code>. The owner and the administrators use an
authenticator app; their current 6-digit code is below (changes every 30 s, ${segundosRestantes()} s left).</p>
<ul>${cuentas}
<li><code>alice@demo.example</code>, <code>bob@demo.example</code>, <code>carol@demo.example</code> →
ordinary users, no code needed</li></ul>
<h2>Messages (${lista.length})</h2>
${correos || "<p>No messages yet.</p>"}
</body></html>`;
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
