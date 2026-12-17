// Lado de los controles del sitio público: menú móvil y botón de accesibilidad a la derecha o a la izquierda
// (doc 35, 2026-12-17). La parte visual (espejo de la cabecera, caja del menú) es CSS y se comprueba en el e2e.
import { afterEach, describe, expect, it } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { Portada } from "@/componentes/sitio/Portada";
import { crearFuenteDatosMock } from "@/datos/mock";
import { CLAVE_LADO, fijarLado, SCRIPT_ARRANQUE_LADO } from "@/lib/ladoControles";
import { SCRIPT_ARRANQUE } from "@/lib/preferencias";

const html = () => document.documentElement;

afterEach(() => {
  html().removeAttribute("data-menu-lado");
  localStorage.clear();
});

describe("lado de los controles", () => {
  it("el script de arranque aplica el lado guardado antes de pintar (y sin nada guardado, derecha)", () => {
    expect(SCRIPT_ARRANQUE).toContain(SCRIPT_ARRANQUE_LADO);
    new Function(SCRIPT_ARRANQUE_LADO)();
    expect(html()).not.toHaveAttribute("data-menu-lado");
    localStorage.setItem(CLAVE_LADO, "izquierda");
    new Function(SCRIPT_ARRANQUE_LADO)();
    expect(html()).toHaveAttribute("data-menu-lado", "izquierda");
  });

  it("los dos interruptores (menú y panel de accesibilidad) cambian lo mismo y se mantienen sincronizados", async () => {
    const usuario = userEvent.setup();
    render(
      <Proveedores fuente={crearFuenteDatosMock(0)}>
        <Portada />
      </Proveedores>,
    );
    const delMenu = screen.getByRole("switch", {
      name: "Lado del menú: a la derecha",
      hidden: true,
    });
    await usuario.click(screen.getByRole("button", { name: /Accesibilidad:/ }));
    const panel = screen.getByRole("region", { name: "Accesibilidad" });
    const delPanel = within(panel).getByRole("switch", {
      name: "Posición del botón: a la derecha",
    });
    expect(delMenu).toHaveAttribute("aria-checked", "true");
    expect(within(panel).getByText("También mueve el menú del móvil.")).toBeInTheDocument();

    await usuario.click(delPanel);
    expect(html()).toHaveAttribute("data-menu-lado", "izquierda");
    expect(localStorage.getItem(CLAVE_LADO)).toBe("izquierda");
    expect(delPanel).toHaveAttribute("aria-checked", "false");
    expect(delMenu).toHaveAttribute("aria-checked", "false");
    expect(delPanel).toHaveFocus(); // el panel sigue abierto y el foco no se pierde

    // «Restablecer» de accesibilidad no toca el lado.
    await usuario.click(within(panel).getByRole("button", { name: "Restablecer" }));
    expect(html()).toHaveAttribute("data-menu-lado", "izquierda");

    await usuario.click(delPanel);
    expect(html()).not.toHaveAttribute("data-menu-lado");
    expect(localStorage.getItem(CLAVE_LADO)).toBe("derecha");
  });

  it("fijarLado avisa a los interruptores aunque el cambio venga de fuera", () => {
    render(
      <Proveedores fuente={crearFuenteDatosMock(0)}>
        <Portada />
      </Proveedores>,
    );
    const delMenu = screen.getByRole("switch", {
      name: "Lado del menú: a la derecha",
      hidden: true,
    });
    act(() => fijarLado("izquierda"));
    expect(delMenu).toHaveAttribute("aria-checked", "false");
  });
});
