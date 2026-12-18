// Collapsible side menu: the arrow collapses/pins it and it is remembered between visits.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PanelLayout } from "@/componentes/estructura/PanelLayout";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { ProveedorSesion } from "@/datos/sesion";
import { crearFuenteDatosMock } from "@/datos/mock";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/inbox",
}));

function renderizar() {
  sessionStorage.setItem(
    "jah-sesion-demo",
    JSON.stringify({ correo: "u@ejemplo.com", nombre: "Usuario", rol: "user", permisos: [] }),
  );
  return render(
    <Proveedores>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <ProveedorSesion>
          <PanelLayout>
            <p>contenido</p>
          </PanelLayout>
        </ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("menú lateral colapsable", () => {
  it("por defecto está fijo y abierto; la flecha dice «Contraer el menú»", async () => {
    const { container } = renderizar();
    const flecha = await screen.findByRole("button", { name: "Contraer el menú" });
    expect(flecha).toHaveAttribute("aria-expanded", "true");
    expect(container.querySelector(".app")).not.toHaveClass("menu-colapsado");
  });

  it("contraer deja solo iconos (los textos siguen en el DOM para los lectores de pantalla) y se recuerda", async () => {
    const usuario = userEvent.setup();
    const { container, unmount } = renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Contraer el menú" }));
    expect(container.querySelector(".app")).toHaveClass("menu-colapsado");
    expect(localStorage.getItem("jah-menu")).toBe("collapsed");
    // Each link still has its accessible name even if the text is not seen.
    expect(screen.getByRole("link", { name: /Redes sociales/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ayuda" })).toBeInTheDocument();
    // With the menu collapsed, the arrow becomes "Open the menu".
    const fijar = screen.getByRole("button", { name: "Abrir el menú" });
    expect(fijar).toHaveAttribute("aria-expanded", "false");
    unmount();
    // On reopening the application, it stays collapsed.
    const otra = renderizar();
    await screen.findByRole("button", { name: "Abrir el menú" });
    expect(otra.container.querySelector(".app")).toHaveClass("menu-colapsado");
  });

  it("fijar abierto lo vuelve a expandir y lo recuerda", async () => {
    const usuario = userEvent.setup();
    localStorage.setItem("jah-menu", "collapsed");
    const { container } = renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Abrir el menú" }));
    expect(container.querySelector(".app")).not.toHaveClass("menu-colapsado");
    expect(localStorage.getItem("jah-menu")).toBe("fixed");
  });

  it("al volver a pintarse el menú, los enlaces siguen siendo los mismos (así no se pierde el foco del teclado)", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: "Contraer el menú" });
    const antes = screen.getByRole("link", { name: /Historial/ });
    antes.focus();
    // Changing the menu state forces it to be painted again.
    await usuario.click(screen.getByRole("button", { name: "Contraer el menú" }));
    const despues = screen.getByRole("link", { name: /Historial/ });
    expect(despues).toBe(antes);
  });

  it("cada pantalla del menú tiene su icono", async () => {
    const { container } = renderizar();
    await screen.findByRole("button", { name: "Contraer el menú" });
    const enlaces = container.querySelectorAll(".nav a");
    expect(enlaces.length).toBeGreaterThan(0);
    for (const a of enlaces) expect(a.querySelector(".icono-menu svg")).not.toBeNull();
  });
});

describe("cajón del menú en móvil: cerrarlo", () => {
  it("la hamburguesa pasa a X, y el velo, la X del cajón y Escape lo cierran", async () => {
    const usuario = userEvent.setup();
    const { container } = renderizar();
    const abrir = await screen.findByRole("button", { name: "Abrir menú" });
    await usuario.click(abrir);
    // Open: the topbar button changes to "Close menu" and the veil appears.
    expect(abrir).toHaveAttribute("aria-expanded", "true");
    expect(container.querySelector(".sidebar")).toHaveClass("open");
    expect(container.querySelector(".menu-velo")).not.toBeNull();
    // Pressing outside (the veil) closes.
    await usuario.click(container.querySelector(".menu-velo")!);
    expect(container.querySelector(".sidebar")).not.toHaveClass("open");
    expect(container.querySelector(".menu-velo")).toBeNull();
    // The X in the drawer's corner also closes.
    await usuario.click(abrir);
    const equis = container.querySelector(".cerrar-cajon-btn") as HTMLElement;
    await usuario.click(equis);
    expect(container.querySelector(".sidebar")).not.toHaveClass("open");
    // And Escape.
    await usuario.click(abrir);
    await usuario.keyboard("{Escape}");
    expect(container.querySelector(".sidebar")).not.toHaveClass("open");
  });
});
