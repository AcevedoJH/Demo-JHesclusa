// Collapsible "Settings" group of the side menu: My account, Preferences, Tokens and connection, Privacy and data.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PanelLayout } from "@/componentes/estructura/PanelLayout";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { ProveedorSesion } from "@/datos/sesion";
import { crearFuenteDatosMock } from "@/datos/mock";

let ruta = "/inbox";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => ruta,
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

const SUBPAGINAS = ["Mi cuenta", "Preferencias", "Tokens y conexión", "Privacidad y datos"];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  ruta = "/inbox";
});

describe("menú «Ajustes» desplegable", () => {
  it("fuera de Ajustes está plegado; se despliega y se pliega con su botón y se recuerda", async () => {
    const usuario = userEvent.setup();
    const { unmount } = renderizar();
    const boton = await screen.findByRole("button", { name: "Ajustes" });
    expect(boton).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Mi cuenta" })).toBeNull();
    await usuario.click(boton);
    expect(boton).toHaveAttribute("aria-expanded", "true");
    const nav = screen.getByRole("navigation", { name: "Navegación" });
    for (const nombre of SUBPAGINAS) {
      expect(within(nav).getByRole("link", { name: nombre })).toBeInTheDocument();
    }
    expect(localStorage.getItem("jah-grupo-ajustes")).toBe("open");
    // On reopening the application it stays unfolded.
    unmount();
    renderizar();
    expect(await screen.findByRole("button", { name: "Ajustes" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("dentro de una de sus páginas se abre solo, marca la página actual y su título sale en la cabecera", async () => {
    ruta = "/settings/tokens";
    renderizar();
    const boton = await screen.findByRole("button", { name: "Ajustes" });
    expect(boton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Tokens y conexión" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "Tokens y conexión" }),
    ).toBeVisible();
  });

  it("se puede plegar aunque estés dentro, y vuelve a abrirse al navegar a otra de sus páginas", async () => {
    const usuario = userEvent.setup();
    ruta = "/settings/account";
    const { rerender } = renderizar();
    const boton = await screen.findByRole("button", { name: "Ajustes" });
    await usuario.click(boton);
    expect(boton).toHaveAttribute("aria-expanded", "false");
    expect(localStorage.getItem("jah-grupo-ajustes")).toBe("closed");
    // Navigating to another page of the group opens it again.
    ruta = "/settings/preferences";
    rerender(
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
    expect(await screen.findByRole("button", { name: "Ajustes" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("con el menú colapsado a iconos, «Ajustes» es un solo enlace a Mi cuenta", async () => {
    localStorage.setItem("jah-menu", "collapsed");
    renderizar();
    const enlace = await screen.findByRole("link", { name: "Ajustes" });
    expect(enlace).toHaveAttribute("href", "/settings/account");
    expect(screen.queryByRole("link", { name: "Preferencias" })).toBeNull();
  });
});
