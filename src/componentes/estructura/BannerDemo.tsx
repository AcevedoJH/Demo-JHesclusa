"use client";

/**
 * Fixed notice that makes it impossible to mistake a demo for the real service. It is shown in two builds:
 *  - sample data in the browser (`NEXT_PUBLIC_MODO_DEMO=1`, the hosted demo): with a way back to the real site;
 *  - local demo with the real server (`npm run demo`, `NEXT_PUBLIC_DEMO_LOCAL=1`): with a link to the local mailbox.
 */
import { usePreferencias } from "@/i18n/proveedor";

/** The real public site, where the hosted demo sends you back. */
export const URL_WEB_REAL = "https://jhesclusa.com";

/** Height reserved for the notice (two lines on a narrow phone). */
const ESPACIO = `
  body { padding-bottom: 52px; }
  .sidebar { padding-bottom: 52px; }
  .a11y-flotante, .toast, .recorrido-tarjeta, .list-sheet { margin-bottom: 52px; }
`;

export function BannerDemo() {
  const { idioma } = usePreferencias();
  const local = process.env.NEXT_PUBLIC_DEMO_LOCAL === "1";
  if (!local && process.env.NEXT_PUBLIC_MODO_DEMO !== "1") return null;
  const es = idioma === "es";
  return (
    <>
      {/* Room for the notice: page content, the side menu and everything docked at the bottom move above it. */}
      <style>{ESPACIO}</style>
      <aside
        aria-label={es ? "Aviso de demo" : "Demo notice"}
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          // Above the page, below menus, sheets and dialogs: an open overlay is never blocked.
          zIndex: 55,
          background: "#b45309",
          color: "#fff",
          fontSize: 13,
          textAlign: "center",
          padding: "8px",
        }}
      >
        <strong>{es ? "Estás en la demo" : "You are in the demo"}</strong>
        {es ? " · datos de ejemplo · nada se envía · " : " · sample data · nothing is sent · "}
        {local ? (
          <a href="/dev/correos" style={{ color: "#fff", textDecoration: "underline" }}>
            {es ? "Buzón y cuentas de prueba" : "Mailbox and sample accounts"}
          </a>
        ) : (
          <a
            href={URL_WEB_REAL}
            rel="noopener"
            style={{ color: "#fff", textDecoration: "underline" }}
          >
            {es ? "Volver a la web real" : "Back to the real site"}
          </a>
        )}
      </aside>
    </>
  );
}
