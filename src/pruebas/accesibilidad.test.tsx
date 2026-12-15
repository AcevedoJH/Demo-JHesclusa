// Accesibilidad en la cuenta (punto 7): al entrar se aplica lo guardado y la tarjeta de Preferencias lo cambia al momento.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { SincronizarAspecto } from "@/componentes/estructura/SincronizarAspecto";
import { AjustesAccesibilidad } from "@/componentes/servidores/AjustesAccesibilidad";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { ProveedorSesion } from "@/datos/sesion";
import { ACCESIBILIDAD_POR_DEFECTO, aplicarAccesibilidad } from "@/lib/accesibilidad";

function renderizar(fuente = crearFuenteDatosMock(0)) {
  render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorSesion>
          <SincronizarAspecto />
          <AjustesAccesibilidad />
        </ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
  return fuente;
}
const raiz = () => document.documentElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem(
    "jah-sesion-demo",
    JSON.stringify({ correo: "titular@ejemplo.com", rol: "owner" }),
  );
  aplicarAccesibilidad(ACCESIBILIDAD_POR_DEFECTO);
});

describe("Accesibilidad", () => {
  it("lo guardado en la cuenta se aplica al entrar y queda copiado en el dispositivo", async () => {
    const fuente = crearFuenteDatosMock(0);
    await fuente.ajustes.guardar({
      accesibilidad: { tamanoTexto: "large", contrasteAlto: true, densidad: "compact" },
    });
    renderizar(fuente);
    await vi.waitFor(() => expect(raiz().getAttribute("data-text")).toBe("large"));
    expect(raiz().getAttribute("data-contrast")).toBe("high");
    expect(raiz().getAttribute("data-density")).toBe("compact");
    expect(raiz().hasAttribute("data-motion")).toBe(false);
    expect(JSON.parse(localStorage.getItem("jah-a11y") ?? "{}").tamanoTexto).toBe("large");
  });

  it("cambiar una opción la guarda en la cuenta y la aplica; volver a lo normal quita el atributo", async () => {
    const usuario = userEvent.setup();
    const fuente = renderizar();
    const casilla = await screen.findByRole("checkbox", { name: /Reducir animaciones/ });
    await vi.waitFor(() => expect(casilla).toBeEnabled());
    await usuario.click(casilla);
    await vi.waitFor(async () =>
      expect((await fuente.ajustes.obtener()).accesibilidad.reducirMovimiento).toBe(true),
    );
    expect(raiz().getAttribute("data-motion")).toBe("reduce");
    await usuario.selectOptions(screen.getByLabelText("Tamaño del texto"), "xlarge");
    await vi.waitFor(() => expect(raiz().getAttribute("data-text")).toBe("xlarge"));
    await usuario.selectOptions(screen.getByLabelText("Tamaño del texto"), "normal");
    await vi.waitFor(() => expect(raiz().hasAttribute("data-text")).toBe(false));
    await usuario.click(casilla);
    await vi.waitFor(() => expect(raiz().hasAttribute("data-motion")).toBe(false));
  });
});
