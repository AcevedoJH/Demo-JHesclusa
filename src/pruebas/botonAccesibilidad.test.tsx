// Botón flotante de accesibilidad del sitio público (doc 35, 2026-12-17).
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { BotonAccesibilidad } from "@/componentes/sitio/BotonAccesibilidad";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { Portada } from "@/componentes/sitio/Portada";
import { crearFuenteDatosMock } from "@/datos/mock";
import { CLAVE_ACCESIBILIDAD } from "@/lib/accesibilidad";

const html = () => document.documentElement;

function renderizar(ui: React.ReactNode, fuente = crearFuenteDatosMock(0)) {
  return render(<Proveedores fuente={fuente}>{ui}</Proveedores>);
}

afterEach(() => {
  for (const a of ["data-text", "data-contrast", "data-motion", "data-density"])
    html().removeAttribute(a);
  localStorage.clear();
  sessionStorage.clear();
});

describe("botón flotante de accesibilidad", () => {
  it("está en la portada y en las páginas con el marco público", () => {
    const { unmount } = renderizar(<Portada />);
    expect(
      screen.getByRole("button", { name: /Accesibilidad: tamaño del texto/ }),
    ).toBeInTheDocument();
    unmount();
    renderizar(
      <MarcoPublico>
        <h1>Página</h1>
      </MarcoPublico>,
    );
    expect(
      screen.getByRole("button", { name: /Accesibilidad: tamaño del texto/ }),
    ).toBeInTheDocument();
  });

  it("abre el panel, aplica cada opción al momento y la guarda en el dispositivo", async () => {
    const u = userEvent.setup();
    renderizar(<BotonAccesibilidad />);
    const boton = screen.getByRole("button", { name: /Accesibilidad: tamaño del texto/ });
    expect(boton).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Accesibilidad" })).toBeNull();

    await u.click(boton);
    expect(boton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: "Accesibilidad" })).toBeVisible();
    // Al abrir, el foco va al tamaño marcado.
    expect(screen.getByRole("radio", { name: "Normal" })).toHaveFocus();

    await u.click(screen.getByRole("radio", { name: "Grande" }));
    expect(html()).toHaveAttribute("data-text", "large");
    await u.click(screen.getByRole("switch", { name: /Contraste alto/ }));
    expect(html()).toHaveAttribute("data-contrast", "high");
    await u.click(screen.getByRole("switch", { name: /Reducir animaciones/ }));
    expect(html()).toHaveAttribute("data-motion", "reduce");
    await u.click(screen.getByRole("switch", { name: /Vista compacta/ }));
    expect(html()).toHaveAttribute("data-density", "compact");
    expect(JSON.parse(localStorage.getItem(CLAVE_ACCESIBILIDAD) ?? "{}")).toEqual({
      reducirMovimiento: true,
      contrasteAlto: true,
      tamanoTexto: "large",
      densidad: "compact",
    });

    // Restablecer lo deja todo como estaba.
    await u.click(screen.getByRole("button", { name: "Restablecer" }));
    for (const a of ["data-text", "data-contrast", "data-motion", "data-density"])
      expect(html()).not.toHaveAttribute(a);
  });

  it("los tamaños se recorren con las flechas, y Escape cierra devolviendo el foco al botón", async () => {
    const u = userEvent.setup();
    renderizar(<BotonAccesibilidad />);
    const boton = screen.getByRole("button", { name: /Accesibilidad: tamaño del texto/ });
    await u.click(boton);
    await u.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Grande" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Grande" })).toHaveFocus();
    await u.keyboard("{ArrowRight}");
    expect(html()).toHaveAttribute("data-text", "xlarge");
    await u.keyboard("{Escape}");
    expect(boton).toHaveAttribute("aria-expanded", "false");
    expect(boton).toHaveFocus();
  });

  it("recupera lo guardado en el dispositivo", async () => {
    localStorage.setItem(
      CLAVE_ACCESIBILIDAD,
      JSON.stringify({ reducirMovimiento: true, tamanoTexto: "xlarge" }),
    );
    const u = userEvent.setup();
    renderizar(<BotonAccesibilidad />);
    await u.click(screen.getByRole("button", { name: /Accesibilidad: tamaño del texto/ }));
    expect(screen.getByRole("radio", { name: "Muy grande" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("switch", { name: /Reducir animaciones/ })).toBeChecked();
    expect(screen.getByRole("switch", { name: /Contraste alto/ })).not.toBeChecked();
  });

  it("con sesión, además lo guarda en la cuenta y enlaza a Preferencias", async () => {
    sessionStorage.setItem(
      "jah-sesion-demo",
      JSON.stringify({
        correo: "ana@ejemplo.com",
        nombre: "Ana",
        avatar: "p01",
        rol: "user",
        permisos: [],
      }),
    );
    const fuente = crearFuenteDatosMock(0);
    const guardar = vi.spyOn(fuente.ajustes, "guardar");
    const u = userEvent.setup();
    renderizar(<BotonAccesibilidad />, fuente);
    await u.click(screen.getByRole("button", { name: /Accesibilidad: tamaño del texto/ }));
    expect(screen.getByText(/se guarda en tu cuenta/)).toBeInTheDocument();
    await u.click(screen.getByRole("switch", { name: /Contraste alto/ }));
    expect(guardar).toHaveBeenCalledWith({ accesibilidad: { contrasteAlto: true } });
    expect(screen.getByRole("link", { name: /Más en Preferencias/ })).toHaveAttribute(
      "href",
      "/settings/preferences",
    );
  });
});
