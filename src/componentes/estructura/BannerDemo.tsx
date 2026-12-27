"use client";

/**
 * Fixed notice that makes it impossible to mistake a demo for the real service. It is shown in two builds:
 *  - sample data in the browser (`NEXT_PUBLIC_MODO_DEMO=1`, the hosted demo): with a way back to the real site;
 *  - local demo with the real server (`npm run demo`, `NEXT_PUBLIC_DEMO_LOCAL=1`): with a link to the local mailbox.
 */
import { usePreferencias } from "@/i18n/proveedor";

/** The real public site, where the hosted demo sends you back. */
export const URL_WEB_REAL = "https://jhesclusa.com";

/**
 * Height reserved for the notice, and its own look (a hover effect cannot be written as an inline style).
 * On a narrow phone the text takes two short lines and the button sits beside it.
 */
const ESTILOS = `
  body { padding-bottom: 56px; }
  .sidebar { padding-bottom: 56px; }
  .a11y-flotante, .toast, .recorrido-tarjeta, .list-sheet { margin-bottom: 56px; }
  .aviso-demo {
    position: fixed; bottom: 0; left: 0; right: 0;
    /* Above the page, below menus, sheets and dialogs: an open overlay is never blocked. */
    z-index: 55;
    display: flex; align-items: center; justify-content: center; gap: 14px;
    min-height: 52px; padding: 8px 12px; box-sizing: border-box;
    background: #b45309; color: #fff; font-size: 13px; line-height: 1.35;
  }
  .aviso-demo p { margin: 0; }
  .aviso-demo a {
    flex: none; display: inline-flex; align-items: center; gap: 6px;
    min-height: 34px; padding: 0 14px; border: 1.5px solid #fff; border-radius: 999px;
    color: #fff; font-weight: 700; text-decoration: none; white-space: nowrap;
    transition: background-color .15s, color .15s, transform .15s, box-shadow .15s;
  }
  .aviso-demo a:hover, .aviso-demo a:focus-visible {
    background: #fff; color: #8a3f06; transform: translateY(-1px); box-shadow: 0 4px 12px rgb(0 0 0 / .25);
  }
  .aviso-demo a:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  .aviso-demo a:active { background: #ffedd5; color: #8a3f06; transform: translateY(0); box-shadow: none; }
  @media (max-width: 600px) {
    .aviso-demo { justify-content: space-between; gap: 10px; }
    .aviso-demo p strong, .aviso-demo p span { display: block; }
    .aviso-demo p span { font-size: 12px; }
    .aviso-demo p i { display: none; }
    /* The bar is taller here (the text wraps): more room is reserved. */
    body { padding-bottom: 68px; }
    .sidebar { padding-bottom: 68px; }
    .a11y-flotante, .toast, .recorrido-tarjeta, .list-sheet { margin-bottom: 68px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .aviso-demo a { transition: none; }
    .aviso-demo a:hover, .aviso-demo a:focus-visible { transform: none; }
  }
`;

export function BannerDemo() {
  const { idioma } = usePreferencias();
  const local = process.env.NEXT_PUBLIC_DEMO_LOCAL === "1";
  if (!local && process.env.NEXT_PUBLIC_MODO_DEMO !== "1") return null;
  const es = idioma === "es";
  return (
    <>
      {/* Room for the notice: page content, the side menu and everything docked at the bottom move above it. */}
      <style>{ESTILOS}</style>
      <aside className="aviso-demo" aria-label={es ? "Aviso de demo" : "Demo notice"}>
        <p>
          <strong>{es ? "Estás en la demo" : "You are in the demo"}</strong>
          <i aria-hidden="true"> · </i>
          <span>{es ? "datos de ejemplo · nada se envía" : "sample data · nothing is sent"}</span>
        </p>
        {local ? (
          <a href="/dev/correos">
            {es ? "Buzón y cuentas de prueba" : "Mailbox and sample accounts"}
          </a>
        ) : (
          <a href={URL_WEB_REAL} rel="noopener">
            <b aria-hidden="true">←</b>
            {es ? "Volver a la web real" : "Back to the real site"}
          </a>
        )}
      </aside>
    </>
  );
}
