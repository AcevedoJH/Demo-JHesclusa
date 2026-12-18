/**
 * LOCAL DEMO MODE: the real server running on an embedded database with sample data.
 *
 * It is switched on ONLY by the explicit variable `JHESCLUSA_DEMO=1` (set by `npm run demo`, never by default,
 * never in the Dockerfile). On top of that, the server refuses to start in demo mode unless it listens on
 * `localhost`: a demo (fake accounts, public sample passwords) must never be reachable from the internet.
 */

/** Is the local demo mode on? */
export const esModoDemo = (env: Record<string, string | undefined> = process.env): boolean =>
  env.JHESCLUSA_DEMO === "1";

const ANFITRIONES_LOCALES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Throws unless `APP_URL` points to this very machine. */
export function exigirDireccionLocal(appUrl: string): void {
  if (!ANFITRIONES_LOCALES.has(new URL(appUrl).hostname)) {
    throw new Error(
      "Demo mode only runs on localhost (APP_URL must point to localhost / 127.0.0.1). Refusing to start.",
    );
  }
}

/** Folder (git-ignored) where the demo keeps its database, its secrets and its 2FA seeds. */
export const carpetaDatosDemo = (env: Record<string, string | undefined> = process.env): string =>
  env.DEMO_DIR || ".demo-data";
