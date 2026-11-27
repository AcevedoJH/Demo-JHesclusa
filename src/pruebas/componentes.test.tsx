// Pruebas de los componentes de interfaz: que se comporten bien con teclado y lectores de pantalla.
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Modal } from "@/componentes/ui/Modal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { Proveedores } from "@/componentes/estructura/Proveedores";

describe("Boton", () => {
  it("no envía formularios por defecto y aplica las clases", () => {
    render(
      <Boton variante="primary" pequeno>
        Hola
      </Boton>,
    );
    const boton = screen.getByRole("button", { name: "Hola" });
    expect(boton).toHaveAttribute("type", "button");
    expect(boton).toHaveClass("btn", "primary", "sm");
  });
});

describe("Campo", () => {
  it("enlaza etiqueta, ayuda y error con el control", () => {
    render(<Campo etiqueta="Correo" ayuda="Tu correo" error="Inválido" />);
    const entrada = screen.getByLabelText("Correo");
    expect(entrada).toHaveAttribute("aria-invalid", "true");
    expect(entrada).toHaveAccessibleDescription("Tu correo Inválido");
  });
});

describe("Modal", () => {
  it("se cierra con Escape y mantiene el foco dentro (trampa de foco)", async () => {
    const cerrar = vi.fn();
    const usuario = userEvent.setup();
    render(
      <Modal abierto titulo="Título" onCerrar={cerrar}>
        <button>Uno</button>
        <button>Dos</button>
      </Modal>,
    );
    expect(screen.getByRole("dialog", { name: "Título" })).toBeInTheDocument();
    // El foco empieza en el primer botón; con Tab pasa al segundo y vuelve al primero.
    expect(screen.getByText("Uno")).toHaveFocus();
    await usuario.tab();
    expect(screen.getByText("Dos")).toHaveFocus();
    await usuario.tab();
    expect(screen.getByText("Uno")).toHaveFocus();
    await usuario.keyboard("{Escape}");
    expect(cerrar).toHaveBeenCalled();
  });

  it("no pinta nada si está cerrado", () => {
    render(
      <Modal abierto={false} titulo="x" onCerrar={() => {}}>
        contenido
      </Modal>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("Preferencias (tema e idioma)", () => {
  it("cambiar el tema lo aplica al documento y lo guarda", async () => {
    const usuario = userEvent.setup();
    render(
      <Proveedores>
        <Preferencias />
      </Proveedores>,
    );
    await usuario.click(screen.getByRole("radio", { name: "Oscuro" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem("jah-theme")).toBe("dark");
  });

  it("cambiar el idioma traduce los rótulos y actualiza <html lang>", async () => {
    const usuario = userEvent.setup();
    render(
      <Proveedores>
        <Preferencias />
      </Proveedores>,
    );
    await usuario.click(screen.getByRole("radio", { name: "English" }));
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByRole("radio", { name: "Dark" })).toBeInTheDocument();
  });
});
