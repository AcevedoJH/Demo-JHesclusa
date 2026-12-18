// Preview when sharing the link (Open Graph): the image exists, measures 1200×630 and weighs little (WhatsApp discards heavy ones).
import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { metadata } from "@/app/layout";
import { URL_PUBLICA } from "@/configuracion/sitio";

describe("vista previa del enlace", () => {
  it("la etiqueta Open Graph apunta a una imagen JPEG de 1200×630 que existe y pesa menos de 300 KB", () => {
    const imagen = (
      metadata.openGraph?.images as { url: string; width: number; height: number }[]
    )[0]!;
    expect(imagen).toMatchObject({ url: "/og/portada.jpg", width: 1200, height: 630 });
    const ruta = `public${imagen.url}`;
    expect(statSync(ruta).size).toBeLessThan(300 * 1024);
    const bytes = readFileSync(ruta);
    expect([bytes[0], bytes[1]]).toEqual([0xff, 0xd8]); // JPEG header
    // Dimensions of the JPEG: read from the SOF0 marker (0xFFC0).
    const sof = bytes.indexOf(Buffer.from([0xff, 0xc0]));
    expect([bytes.readUInt16BE(sof + 7), bytes.readUInt16BE(sof + 5)]).toEqual([1200, 630]);
  });

  it("la dirección base es la pública (las rutas relativas se completan con ella) y hay tarjeta grande en X/Twitter", () => {
    expect(String(metadata.metadataBase)).toBe(`${URL_PUBLICA}/`);
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
  });
});
