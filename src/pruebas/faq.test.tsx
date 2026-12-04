// Pruebas de la página pública de preguntas frecuentes.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaginaFaq } from "@/componentes/estructura/PaginaFaq";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { PREGUNTAS_FRECUENTES } from "@/contenido/faq";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

beforeEach(() => localStorage.clear());

describe("Preguntas frecuentes", () => {
  function renderizar() {
    return render(
      <Proveedores>
        <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
          <PaginaFaq />
        </ProveedorDatos>
      </Proveedores>,
    );
  }

  it("muestra todas las preguntas cerradas, enlaza al contacto y tiene botón de volver", () => {
    renderizar();
    expect(
      screen.getByRole("heading", { level: 1, name: "Preguntas frecuentes" }),
    ).toBeInTheDocument();
    // Solo los del contenido: la cabecera del sitio tiene además su propio botón de menú (móvil).
    const botones = within(screen.getByRole("main")).getAllByRole("button", { expanded: false });
    expect(botones).toHaveLength(PREGUNTAS_FRECUENTES.length);
    expect(screen.getByRole("link", { name: "Contactar con soporte" })).toHaveAttribute(
      "href",
      "/contact",
    );
    expect(screen.getByRole("link", { name: /Volver a JHesclusa/ })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("una respuesta con enlace lo ofrece al abrirla", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(screen.getByRole("button", { name: /He visto contenido ilícito/ }));
    expect(screen.getByRole("link", { name: "Ir al formulario de denuncias" })).toHaveAttribute(
      "href",
      "/legal/denuncias",
    );
  });

  it("el contenido es público: no menciona nada de administración", () => {
    const todo = JSON.stringify(PREGUNTAS_FRECUENTES).toLowerCase();
    for (const palabra of [
      "moderación",
      "moderacion",
      "usuarios y permisos",
      "administrador delegado",
    ]) {
      expect(todo).not.toContain(palabra);
    }
  });
});
