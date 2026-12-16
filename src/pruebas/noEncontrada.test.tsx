// La página 404 y la pantalla de error no dejan a nadie sin salida: enlaces a las zonas principales.
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import NoEncontrada from "@/app/not-found";
import ErrorInesperado from "@/app/error";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { crearFuenteDatosMock } from "@/datos/mock";

const ENLACES = ["/", "/login", "/docs", "/about", "/faq", "/contact"];

describe("404 y pantalla de error", () => {
  it("la 404 lleva la cabecera del sitio y enlaces a portada, acceso, documentación, sobre nosotros, FAQ y contacto", () => {
    render(
      <Proveedores fuente={crearFuenteDatosMock(0)}>
        <NoEncontrada />
      </Proveedores>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Página no encontrada" })).toBeVisible();
    const salidas = screen.getByRole("navigation", { name: /Puedes volver a la portada/ });
    const destinos = within(salidas)
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(destinos).toEqual(ENLACES);
    expect(screen.getByRole("navigation", { name: "Navegación principal" })).toBeInTheDocument();
  });

  it("la pantalla de error ofrece reintentar y las mismas salidas", () => {
    render(
      <Proveedores fuente={crearFuenteDatosMock(0)}>
        <ErrorInesperado error={new Error("x")} reset={() => {}} />
      </Proveedores>,
    );
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeVisible();
    const salidas = screen.getByRole("navigation", { name: /Puedes volver a la portada/ });
    expect(within(salidas).getAllByRole("link")).toHaveLength(ENLACES.length);
  });
});
