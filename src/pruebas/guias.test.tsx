import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { ProveedorSesion } from "@/datos/sesion";
import { crearFuenteDatosMock } from "@/datos/mock";
import { PaginaTutorial } from "@/componentes/sitio/PaginaDocs";
import { ARTICULOS_AYUDA } from "@/contenido/ayuda";
import { TUTORIALES_PUBLICOS } from "@/contenido/sitio";
import { bloquesDe, pasosDe, trozosDe } from "@/lib/guias";

const DATOS = [
  "datos-de-cada-servicio",
  "datos-instagram",
  "datos-telegram",
  "datos-ntfy",
  "datos-correo",
  "datos-webhook",
  "datos-api",
] as const;

function renderizar(slug: string) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <ProveedorSesion>
          <PaginaTutorial slug={slug} />
        </ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

describe("formato de las guías (lib/guias)", () => {
  it("«1) … 2) …» se parte en pasos; un texto normal no", () => {
    expect(pasosDe("1) Abre esto. 2) Pulsa aquello. 3) Listo.")).toEqual([
      "Abre esto.",
      "Pulsa aquello.",
      "Listo.",
    ]);
    expect(pasosDe("Un párrafo normal.")).toBeNull();
    expect(pasosDe("1) Solo uno.")).toBeNull();
  });

  it("reconoce subtítulos y notas (en español y en inglés)", () => {
    const b = bloquesDe([
      "## Parte 1",
      "Qué necesitas: un móvil.",
      "Consejo: apunta la fecha.",
      "Ojo: no lo compartas.",
      "Tip: write the date.",
      "Careful: do not share it.",
      "What you need: a phone.",
      "Texto.",
    ]);
    expect(b.map((x) => (x.tipo === "nota" ? x.nota : x.tipo))).toEqual([
      "titulo",
      "necesitas",
      "consejo",
      "ojo",
      "consejo",
      "ojo",
      "necesitas",
      "texto",
    ]);
  });

  it("negritas y enlaces: solo https o rutas internas; nada de HTML", () => {
    const t = trozosDe(
      "Pulsa **Guardar** y abre [Meta](https://developers.facebook.com) o [el catálogo](/catalog).",
    );
    expect(t.filter((x) => x.tipo === "negrita")).toHaveLength(1);
    const enlaces = t.filter((x) => x.tipo === "enlace");
    expect(enlaces.map((e) => e.tipo === "enlace" && e.externo)).toEqual([true, false]);
    // Un enlace http (sin cifrar) o con javascript: NO se convierte en enlace.
    const mal = trozosDe("[x](http://malo.com) [y](javascript:alert(1))");
    expect(mal.some((x) => x.tipo === "enlace")).toBe(false);
  });
});

describe("guías de «dónde consigo los datos» (tutoriales públicos)", () => {
  it("están en los tutoriales públicos, son de la Ayuda y no son de administración", () => {
    for (const id of DATOS) {
      expect(TUTORIALES_PUBLICOS, id).toContain(id);
      const a = ARTICULOS_AYUDA.find((x) => x.id === id);
      expect(a, id).toBeDefined();
      expect(a?.requiere, id).toBeUndefined();
    }
  });

  it("español e inglés tienen la misma estructura (mismos bloques, pasos y enlaces)", () => {
    for (const id of DATOS) {
      const a = ARTICULOS_AYUDA.find((x) => x.id === id)!;
      const forma = (p: string[]) =>
        bloquesDe(p).map((b) =>
          b.tipo === "pasos"
            ? `pasos:${b.pasos.length}`
            : b.tipo === "nota"
              ? `nota:${b.nota}`
              : b.tipo,
        );
      expect(forma(a.cuerpo.en), id).toEqual(forma(a.cuerpo.es));
      const enlaces = (p: string[]) =>
        p.join("\n").match(/\]\((https:\/\/[^)\s]*|\/[^)\s]*)\)/g) ?? [];
      expect(enlaces(a.cuerpo.en), id).toEqual(enlaces(a.cuerpo.es));
    }
  });

  it("todos los enlaces son https o rutas internas, y ninguna guía lleva un secreto de ejemplo realista", () => {
    for (const id of DATOS) {
      const a = ARTICULOS_AYUDA.find((x) => x.id === id)!;
      for (const idioma of ["es", "en"] as const) {
        const texto = a.cuerpo[idioma].join("\n");
        expect(texto, `${id}/${idioma}`).not.toMatch(/\]\(http:\/\//);
        expect(texto, `${id}/${idioma}`).not.toMatch(/\]\((?!https:\/\/|\/)/);
        // Ni un token de Meta (EAA…), ni uno de Telegram con 9+ cifras seguidas de «:», ni claves sk-/xkeysib-/re_.
        expect(texto, `${id}/${idioma}`).not.toMatch(
          /EAA[A-Za-z0-9]{10,}|\d{9,}:[A-Za-z0-9_-]{20,}|sk-|xkeysib-|re_[A-Za-z0-9]{10,}/,
        );
      }
    }
  });

  it("la guía de Instagram se pinta con partes, pasos, notas y enlaces externos seguros", () => {
    const { container } = renderizar("datos-instagram");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Instagram: consigue tu clave de acceso y tu ID",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Parte 4 · Genera tu clave de acceso" }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll(".guia-nota-ojo").length).toBeGreaterThan(0);
    expect(container.querySelectorAll(".guia-nota-necesitas").length).toBe(1);
    expect(container.querySelectorAll(".guia-pasos li").length).toBeGreaterThan(15);
    const externos = container.querySelectorAll('a[target="_blank"]');
    expect(externos.length).toBeGreaterThan(3);
    externos.forEach((a) => {
      expect(a.getAttribute("href")).toMatch(/^https:\/\//);
      expect(a.getAttribute("rel")).toContain("noopener");
    });
    // Los nombres de campo coinciden con los del servidor multiuso.
    const cuerpo = container.textContent ?? "";
    expect(cuerpo).toContain("Token de acceso de Instagram");
    expect(cuerpo).toContain("ID de la cuenta de Instagram");
    expect(cuerpo).toContain("me/accounts?fields=name,instagram_business_account");
  });

  it("cada guía se abre, tiene título y su botón al catálogo", () => {
    for (const id of DATOS) {
      const { unmount } = renderizar(id);
      const a = ARTICULOS_AYUDA.find((x) => x.id === id)!;
      expect(screen.getByRole("heading", { level: 1, name: a.titulo.es })).toBeInTheDocument();
      expect(screen.getByTestId("tuto-ir-panel")).toBeInTheDocument();
      unmount();
    }
  });

  it("los pasos de «Telegram» usan los nombres de campo reales del servicio de avisos", () => {
    const { container } = renderizar("datos-telegram");
    const t = container.textContent ?? "";
    for (const campo of ["Token del bot", "Detectar mi chat", "Enviar aviso de prueba"])
      expect(t).toContain(campo);
    within(container).getByText(/BotFather/, { selector: "b" });
  });
});

describe("enlazado interno entre guías", () => {
  const todos = ARTICULOS_AYUDA.flatMap((a) =>
    (["es", "en"] as const).flatMap((i) =>
      [...a.cuerpo[i].join("\n").matchAll(/\]\(\/aprender\/([a-z0-9-]+)\)/g)].map((m) => ({
        desde: a.id,
        idioma: i,
        a: m[1] ?? "",
      })),
    ),
  );

  it("todo enlace a /aprender/<guía> apunta a un tutorial público que existe", () => {
    expect(todos.length).toBeGreaterThan(10);
    for (const e of todos)
      expect(TUTORIALES_PUBLICOS, `${e.desde}/${e.idioma} → ${e.a}`).toContain(e.a);
  });

  it("el mapa enlaza con cada una de las seis guías, con el título como enlace, en español e inglés", () => {
    const mapa = ARTICULOS_AYUDA.find((a) => a.id === "datos-de-cada-servicio")!;
    for (const i of ["es", "en"] as const) {
      const enlaces = [
        ...mapa.cuerpo[i].join("\n").matchAll(/\]\(\/aprender\/([a-z0-9-]+)\)/g),
      ].map((m) => m[1]);
      for (const g of DATOS.filter((x) => x !== "datos-de-cada-servicio"))
        expect(enlaces, `${g}/${i}`).toContain(g);
    }
  });

  it("cada guía de un servicio vuelve al mapa y propone el siguiente paso (Claude Code)", () => {
    for (const id of DATOS.filter((x) => x !== "datos-de-cada-servicio")) {
      const a = ARTICULOS_AYUDA.find((x) => x.id === id)!;
      for (const i of ["es", "en"] as const) {
        const t = a.cuerpo[i].join("\n");
        expect(t, `${id}/${i}`).toContain("(/aprender/datos-de-cada-servicio)");
        expect(t, `${id}/${i}`).toContain("(/aprender/conectar-claude-code)");
      }
    }
  });

  it("en la página del mapa, los títulos de las guías son enlaces que llevan a su tutorial", () => {
    renderizar("datos-de-cada-servicio");
    const hrefs = (nombre: string) =>
      screen.getAllByRole("link", { name: nombre }).map((a) => a.getAttribute("href"));
    expect(hrefs("Instagram: consigue tu clave de acceso y tu ID")).toContain(
      "/aprender/datos-instagram",
    );
    expect(hrefs("Consulta a una API")).toContain("/aprender/datos-api");
  });
});
