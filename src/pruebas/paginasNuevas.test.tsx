// Pruebas de las páginas «Sobre nosotros» y «Demo», la ayuda de la casilla de denuncias y las fechas legales.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
  it("tiene las secciones pedidas, deja visibles los datos pendientes y enlaza al aviso legal y al contacto", () => {
    renderizar(<PaginaSobreNosotros />);
    for (const h of [
      "Por qué existe",
      "Cómo surgió",
      "Quién hay detrás",
      "Colaboradores",
      "Contacto",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name: h })).toBeInTheDocument();
    }
    expect(screen.getAllByText(/TODO-TITULAR/).length).toBeGreaterThan(0);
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
  it("hay una entrada por documento y, mientras no haya fecha, se dice que está pendiente", () => {
    expect(Object.keys(FECHAS_LEGALES).sort()).toEqual([...CLAVES_LEGALES].sort());
    renderizar(<PaginaLegal clave="privacidad" />);
    expect(screen.getByText("Última actualización: pendiente de publicación")).toBeVisible();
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
