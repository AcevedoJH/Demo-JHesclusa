/**
 * Manifest of the installable app (PWA, level 1).
 *
 * It is just a data file the browser reads to offer "Install app" / "Add to Home Screen": the
 * site opens in its own window, without the browser bar and with its own icon. There is NO service worker (level 2) nor
 * any caching: it is exactly the same website, installed; with no internet the browser's own screen appears.
 * Next publishes it at `/manifest.webmanifest` and adds the `<link rel="manifest">` tag itself.
 *
 * The icons (`public/icons/`) belong to the installed app (not the landing page symbol): "JH" with a server in the
 * H, on navy blue. "any" (192
 * and 512) keeps the transparent rounded corners; "maskable" has a full-bleed background and the drawing at 80 %
 * (Android crops it with whatever shape its launcher wants and must not cut the J or the H); Apple's (180) is full-bleed
 * because iOS adds its own corners.
 */
import type { MetadataRoute } from "next";

/** Brand action blue (the same as the icon and `--accent` in light mode). */
export const COLOR_MARCA = "#2F6DF6";

export default function manifest(): MetadataRoute.Manifest {
  return {
    // `id` fixes the identity of the app even if the start address changes some day.
    id: "/",
    name: "JHesclusa",
    short_name: "JHesclusa",
    description:
      "Tu agente propone. Tú decides. Panel para revisar y aprobar lo que propone tu agente de IA.",
    lang: "es",
    // Opens on the inbox (with no session, the panel leads to sign-in by itself).
    start_url: "/inbox",
    scope: "/",
    display: "standalone",
    background_color: COLOR_MARCA,
    theme_color: COLOR_MARCA,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
