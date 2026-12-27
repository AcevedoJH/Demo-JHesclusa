// Level 1 PWA: the site publishes its manifest and icons, and the page links them (no service worker).
import { expect, test } from "@playwright/test";

test("el manifiesto se sirve, los iconos existen y la portada los enlaza", async ({
  page,
  request,
}) => {
  const r = await request.get("/manifest.webmanifest");
  expect(r.status()).toBe(200);
  const m = await r.json();
  expect(m.name).toBe("JHesclusa");
  expect(m.display).toBe("standalone");
  for (const i of m.icons) {
    const ri = await request.get(i.src);
    expect(ri.status(), i.src).toBe(200);
    expect(ri.headers()["content-type"]).toContain("image/png");
  }
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    /apple-touch-icon\.png/,
  );
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#2F6DF6");
  // No service worker: none must have registered.
  const registros = await page.evaluate(
    async () => (await navigator.serviceWorker.getRegistrations()).length,
  );
  expect(registros).toBe(0);
});
