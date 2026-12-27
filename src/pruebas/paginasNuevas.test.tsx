// Tests of the "About us" and "Demo" pages, the report checkbox's help and the legal dates.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TITULAR } from "@/configuracion/titular";
import { PaginaDemo } from "@/componentes/estructura/PaginaDemo";
import { PaginaDenuncias } from "@/componentes/estructura/PaginaDenuncias";
import { PaginaLegal } from "@/componentes/estructura/PaginaLegal";
import { PaginaSobreNosotros } from "@/componentes/estructura/PaginaSobreNosotros";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { CLAVES_LEGALES, FECHAS_LEGALES } from "@/contenido/legal";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

function renderizar(ui: React.ReactNode) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>{ui}</ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => localStorage.clear());

describe("Demo (provisional)", () => {
  it("no pide datos y enlaza a Cómo funciona, la documentación y la portada", () => {
    renderizar(<PaginaDemo />);
    expect(screen.getByRole("heading", { level: 1, name: "Demo en desarrollo" })).toBeVisible();
    const principal = screen.getByRole("main");
    expect(principal.querySelectorAll("input, textarea, select, form")).toHaveLength(0);
    const dentro = within(principal);
    expect(dentro.getByRole("link", { name: "Cómo funciona" })).toHaveAttribute(
      "href",
      "/docs/como-funciona",
    );
    expect(dentro.getByRole("link", { name: "Documentación" })).toHaveAttribute("href", "/docs");
    expect(dentro.getByRole("link", { name: "Volver a la portada" })).toHaveAttribute("href", "/");
  });
});

describe("Sobre nosotros", () => {
  it("tiene las secciones pedidas, ya no deja marcadores pendientes y enlaza al aviso legal y al contacto", () => {
    renderizar(<PaginaSobreNosotros />);
    // "Who is behind" goes first, as a card with the legal notice's data; there is no collaborators section.
    const titulos = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titulos.slice(0, 2)).toEqual(["Quién hay detrás", "Por qué existe"]);
    expect(titulos).toEqual(expect.arrayContaining(["Cómo surgió", "Contacto"]));
    expect(titulos).not.toContain("Colaboradores");
    expect(screen.getByText(TITULAR.nombre)).toBeVisible();
    expect(screen.getByText(TITULAR.nif, { exact: false })).toBeVisible();
    expect(screen.getByRole("link", { name: TITULAR.correoContacto })).toBeVisible();
    expect(screen.queryByText(/TODO-TITULAR/)).not.toBeInTheDocument();
    // Safe external links: recuperafit.es and the owner's portfolio.
    for (const [nombre, url] of [
      ["recuperafit.es", "https://recuperafit.es"],
      ["acevedojavier.dev", "https://acevedojavier.dev"],
    ]) {
      const enlace = screen.getByRole("link", { name: nombre });
      expect(enlace).toHaveAttribute("href", url);
      expect(enlace).toHaveAttribute("target", "_blank");
      expect(enlace).toHaveAttribute("rel", expect.stringContaining("noopener"));
    }
    expect(screen.getAllByRole("link", { name: "aviso legal" })[0]).toHaveAttribute(
      "href",
      "/legal/aviso",
    );
    expect(screen.getByRole("link", { name: "formulario de contacto" })).toHaveAttribute(
      "href",
      "/contact",
    );
  });
});

describe("Denuncias: casilla de no identificarse", () => {
  it("explica que identificarse es obligatorio salvo en los delitos de los arts. 3 a 7 y cita el fundamento", () => {
    renderizar(<PaginaDenuncias />);
    expect(screen.getByText(/Directiva 2011\/93\/UE puedes no identificarte/)).toBeVisible();
    expect(screen.getByText(/art\. 16\.2\.c/)).toBeVisible();
  });

  it("sin correo (y con la casilla marcada) avisa de que no habrá acuse ni decisión", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaDenuncias />);
    expect(screen.queryByText(/Sin correo no podremos/)).not.toBeInTheDocument();
    await usuario.click(screen.getByRole("checkbox", { name: /explotación sexual de menores/ }));
    expect(
      screen.getByText(/Sin correo no podremos enviarte el acuse de recibo ni nuestra decisión/),
    ).toBeVisible();
    await usuario.type(screen.getByLabelText("Tu correo (opcional)"), "yo@ejemplo.com");
    expect(screen.queryByText(/Sin correo no podremos/)).not.toBeInTheDocument();
  });

  it("sin la casilla, nombre y correo siguen siendo obligatorios", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaDenuncias />);
    await usuario.type(screen.getByLabelText("¿Qué contenido es?"), "algo");
    await usuario.type(screen.getByLabelText(/¿Dónde está\?/), "https://ejemplo.org/p/1");
    await usuario.type(screen.getByLabelText("¿Por qué crees que es ilícito?"), "porque sí");
    await usuario.click(screen.getByRole("checkbox", { name: /Declaro de buena fe/ }));
    await usuario.click(screen.getByRole("button", { name: "Enviar notificación" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/tu nombre y tu correo/);
  });
});

describe("Fechas de los documentos legales", () => {
  it("hay una entrada por documento y llevan la fecha de apertura (14-12-2026), salvo los que cambiaron después", () => {
    expect(Object.keys(FECHAS_LEGALES).sort()).toEqual([...CLAVES_LEGALES].sort());
    // Only the dates of the documents that changed: cookies (17-12), terms (21-12) and privacy (22-12).
    const cambiados: Partial<Record<string, string>> = {
      cookies: "2026-12-17",
      privacidad: "2026-12-22",
      terminos: "2026-12-21",
    };
    for (const [clave, f] of Object.entries(FECHAS_LEGALES))
      expect(f, clave).toBe(cambiados[clave] ?? "2026-12-14");
    renderizar(<PaginaLegal clave="privacidad" />);
    expect(document.querySelector("time")).toHaveAttribute("datetime", "2026-12-22");
    expect(screen.getByText(/22 de diciembre de 2026/)).toBeVisible();
  });

  it("con fecha, se muestra con el formato del idioma y como <time>", () => {
    const anterior = FECHAS_LEGALES.cookies;
    FECHAS_LEGALES.cookies = "2027-01-15";
    try {
      renderizar(<PaginaLegal clave="cookies" />);
      const marca = document.querySelector("time");
      expect(marca).toHaveAttribute("datetime", "2027-01-15");
      expect(marca?.textContent).toMatch(/15 de enero de 2027/);
    } finally {
      FECHAS_LEGALES.cookies = anterior;
    }
  });
});

describe("Documentación: orden de lectura y tarjetas", () => {
  it("la página de documentación lleva primero el artículo (con Anterior/Siguiente) y después «Más documentación»", async () => {
    const { PaginaDocumentacion } = await import("@/componentes/sitio/PaginaDocs");
    renderizar(<PaginaDocumentacion slug="como-funciona" />);
    const articulo = document.querySelector(".sitio-docs-contenido")!;
    const lateral = document.querySelector(".sitio-docs-lateral")!;
    expect(
      articulo.compareDocumentPosition(lateral) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(lateral as HTMLElement).getByRole("heading", { name: "Más documentación" }),
    ).toBeInTheDocument();
    expect(within(articulo as HTMLElement).getByRole("link", { name: /Siguiente:/ })).toBeVisible();
  });

  it("cada tarjeta del índice tiene un único enlace (el CSS lo estira a toda la tarjeta)", async () => {
    const { IndiceDocs } = await import("@/componentes/sitio/PaginaDocs");
    renderizar(<IndiceDocs />);
    const tarjetas = document.querySelectorAll(".sitio-lista-paginas li");
    expect(tarjetas.length).toBeGreaterThan(5);
    for (const t of tarjetas) expect(t.querySelectorAll("a")).toHaveLength(1);
  });
});
