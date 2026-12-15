// @vitest-environment node
// Plantilla HTML de los correos: marca, un solo botón, escape de todo y cosas que NO debe llevar (el Worker de
// avisos también las rechaza; aquí se comprueba que la plantilla nunca las genera).
import { describe, expect, it } from "vitest";
import { correoHtml, esc } from "@/servidor/correo/plantillaHtml";
import { mensajeInvitacion, nombreParaCorreo } from "@/servidor/invitaciones/mensaje";
import { mensajeVerificacion } from "@/servidor/correo/mensajeVerificacion";

const ORIGEN = "https://panel.ejemplo.dev";
const ENLACE = `${ORIGEN}/register?i=${"A".repeat(43)}`;
const base = {
  idioma: "es" as const,
  origen: ORIGEN,
  titulo: "Hola",
  parrafos: ["Un párrafo."],
  boton: { texto: "Entrar", enlace: ENLACE },
};

/** Todos los valores de href/src del HTML. */
const urls = (html: string) => [...html.matchAll(/\b(?:href|src)="([^"]*)"/g)].map((m) => m[1]!);

describe("esc", () => {
  it("escapa & < > y las dos comillas", () => {
    expect(esc(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;",
    );
  });
});

describe("correoHtml", () => {
  it("lleva la marca en texto (sin imagen), título, párrafo, UN botón con el enlace, aviso legal y el idioma", () => {
    const h = correoHtml(base);
    expect(h).toContain('<html lang="es">');
    // La marca es texto: nunca una imagen remota (se veía como icono roto en Gmail y Yahoo).
    expect(h).toContain(">JHesclusa</span>");
    expect(h).not.toContain("<img");
    expect(h).not.toContain("logo.png");
    expect(h).toContain(">Hola</h1>");
    expect(h).toContain("Un párrafo.");
    expect(h.match(/<a /g)!.length).toBe(3); // botón + Términos + Privacidad
    expect(urls(h)).toContain(ENLACE);
    expect(urls(h)).toContain(`${ORIGEN}/terms`);
    expect(urls(h)).toContain(`${ORIGEN}/privacy`);
  });

  it("escapa el texto: un título o un párrafo con HTML no inyecta nada", () => {
    const h = correoHtml({
      ...base,
      titulo: "<script>x()</script>",
      parrafos: ['<img src="https://malo.es/p.gif" onerror="x()">'],
      notas: ["<b>negrita</b>"],
    });
    expect(h).not.toContain("<script");
    expect(h).not.toContain("<b>");
    // El texto del párrafo aparece escapado, pero NO como enlace ni imagen reales.
    expect(urls(h)).not.toContain("https://malo.es/p.gif");
    expect(h).not.toContain('<img src="https://malo.es');
    // Las comillas del texto quedan escapadas, así que no puede salirse de ningún atributo.
    expect(h).toContain(
      "&lt;img src=&quot;https://malo.es/p.gif&quot; onerror=&quot;x()&quot;&gt;",
    );
  });

  it("solo genera enlaces e imágenes https, sin scripts, formularios ni imágenes de datos", () => {
    const h = correoHtml({ ...base, notas: ["Una nota."] });
    for (const u of urls(h)) expect(u.startsWith("https://")).toBe(true);
    expect(h).not.toMatch(/<(script|iframe|form|object|embed|svg|input|button|meta|link|style)\b/i);
    expect(h).not.toMatch(/javascript:|data:|\bon[a-z]+=|@import/i);
  });

  it("con un origen que no es https (desarrollo) no pone enlaces, pero sí la marca en texto", () => {
    const h = correoHtml({ ...base, origen: "http://localhost:3000" });
    expect(h).not.toContain("<img");
    expect(urls(h).filter((u) => !u.startsWith("https://"))).toEqual([]);
    expect(h).toContain(">JHesclusa</span>");
  });

  it("el enlace pequeño bajo las notas sale solo si es https y su texto va escapado", () => {
    const ok = correoHtml({
      ...base,
      enlaceNota: { texto: "Cambiar <aviso>", enlace: `${ORIGEN}/settings/preferences#avisos` },
    });
    expect(urls(ok)).toContain(`${ORIGEN}/settings/preferences#avisos`);
    expect(ok).toContain("Cambiar &lt;aviso&gt;");
    expect(ok.match(/<a /g)!.length).toBe(4); // botón + enlace pequeño + Términos + Privacidad
    for (const enlace of ["http://x.es", "javascript:alert(1)", "/ruta"]) {
      const h = correoHtml({ ...base, enlaceNota: { texto: "Cambiar", enlace } });
      expect(h).not.toContain(">Cambiar<");
    }
  });

  it("un enlace del botón que no sea https no genera botón", () => {
    for (const enlace of ["http://x.es", "javascript:alert(1)", "no es una url", "/ruta"]) {
      const h = correoHtml({ ...base, boton: { texto: "Entrar", enlace } });
      expect(h).not.toContain(">Entrar<");
    }
  });

  it("es ligero (mucho menos que el límite de 30 KB del Worker) y bilingüe", () => {
    expect(Buffer.byteLength(correoHtml(base))).toBeLessThan(6 * 1024);
    expect(correoHtml({ ...base, idioma: "en" })).toContain("You received this message");
  });
});

describe("correos con HTML", () => {
  const caduca = new Date("2026-12-31T10:00:00Z");
  it("invitación: HTML con botón «Crear mi cuenta» y el texto plano conserva el enlace completo", () => {
    for (const idioma of ["es", "en"] as const) {
      const m = mensajeInvitacion("a@b.es", ENLACE, ORIGEN, caduca, idioma);
      expect(m.texto).toContain(ENLACE);
      expect(m.html).toContain(ENLACE);
      expect(m.html).toContain(idioma === "es" ? ">Crear mi cuenta<" : ">Create my account<");
      // El HTML nunca muestra el código de invitación ni el enlace como texto largo a la vista.
      expect(m.html).not.toContain(`>${ENLACE}<`);
    }
  });
  it("verificación: HTML con botón y texto plano con el enlace", () => {
    const enlace = `${ORIGEN}/verify-email?t=${"B".repeat(30)}`;
    for (const idioma of ["es", "en"] as const) {
      const m = mensajeVerificacion("a@b.es", enlace, caduca, idioma, ORIGEN);
      expect(m.texto).toContain(enlace);
      expect(m.html).toContain(enlace);
      expect(m.html).toContain(idioma === "es" ? ">Confirmar mi correo<" : ">Confirm my email<");
    }
  });
});

describe("nombre de quien invita", () => {
  const caduca = new Date("2026-12-31T10:00:00Z");
  it("sale en el asunto, el texto y el HTML (es y en); sin nombre, redacción neutra", () => {
    const es = mensajeInvitacion("a@b.es", ENLACE, ORIGEN, caduca, "es", "Javier");
    expect(es.asunto).toBe("Javier te ha invitado a JHesclusa");
    expect(es.texto).toContain("Javier te ha invitado a JHesclusa (beta cerrada).");
    expect(es.html).toContain(">Javier te ha invitado a JHesclusa</h1>");
    const en = mensajeInvitacion("a@b.es", ENLACE, ORIGEN, caduca, "en", "Javier");
    expect(en.asunto).toBe("Javier has invited you to JHesclusa");
    expect(en.html).toContain("Javier has invited you to the JHesclusa closed beta");
    const neutro = mensajeInvitacion("a@b.es", ENLACE, ORIGEN, caduca, "es", null);
    expect(neutro.asunto).toBe("Tu invitación a JHesclusa");
    expect(neutro.html).toContain(">Te han invitado a JHesclusa</h1>");
  });
  it("limpia el nombre: controles, saltos de línea, signos peligrosos, espacios y longitud", () => {
    expect(nombreParaCorreo("  Ana \n  María  ")).toBe("Ana María");
    expect(nombreParaCorreo('Ana<script>"x"=1:')).toBe("Ana script x 1");
    expect(nombreParaCorreo("Ana\u202eBob\u0000")).toBe("Ana Bob");
    expect(nombreParaCorreo("x".repeat(100))).toHaveLength(60);
    for (const vacio of [null, undefined, "", "   ", "<>"])
      expect(nombreParaCorreo(vacio)).toBeNull();
  });
  it("un nombre con HTML no inyecta nada en el correo", () => {
    const m = mensajeInvitacion(
      "a@b.es",
      ENLACE,
      ORIGEN,
      caduca,
      "es",
      '<img src="https://malo.es/x">',
    );
    // El correo no lleva ninguna imagen (ni la de la plantilla ni la colada por el texto).
    expect(m.html!).not.toContain("<img");
    expect(m.asunto).not.toContain("<");
    expect(urls(m.html!)).not.toContain("https://malo.es/x");
  });
});
