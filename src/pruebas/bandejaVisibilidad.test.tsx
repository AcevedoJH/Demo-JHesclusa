// Pruebas de la bandeja: lo editable se nota, el lápiz de la vista previa y la vista ampliada del escritorio.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Bandeja } from "@/componentes/panel/Bandeja";
import { ProveedorBandeja } from "@/componentes/panel/ProveedorBandeja";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/inbox",
}));

function renderizar() {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <ProveedorBandeja>
          <Bandeja />
        </ProveedorBandeja>
      </ProveedorDatos>
    </Proveedores>,
  );
}
const ETIQUETA = "Texto de la publicación";
const AMPLIAR = "Ampliar la publicación a pantalla completa";
const SALIR = "Salir de la pantalla completa";

beforeEach(() => localStorage.clear());

describe("Bandeja: sin tarjetas de recuento", () => {
  it("ya no hay tarjetas grandes arriba: el recuento está en cada pestaña", async () => {
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    expect(document.querySelector(".grid-stats, .stat")).toBeNull();
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveTextContent("Pendientes (3)");
  });
});

describe("Bandeja: se nota lo que se puede editar", () => {
  it("los campos editables llevan un lápiz y el texto alternativo se explica", async () => {
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    const campo = (nombre: string) =>
      (screen.getByLabelText(nombre) as HTMLElement).closest(".field") as HTMLElement;
    expect(campo(ETIQUETA)).toHaveClass("editable");
    expect(campo(ETIQUETA).querySelector(".icono-lapiz")).not.toBeNull();
    expect(campo("Texto alternativo")).toHaveClass("editable");
    expect(campo("Texto alternativo")).toHaveTextContent(
      /Describe la imagen para quien no puede verla/,
    );
    expect(campo("Fecha y hora de publicación")).toHaveClass("editable");
    // El medio no se edita: sin lápiz y deshabilitado.
    const medio = campo("Medio (no editable)");
    expect(medio).not.toHaveClass("editable");
    expect(within(medio).getByRole("textbox")).toBeDisabled();
  });

  it("lo que ya no se puede editar (en cola) pierde el lápiz y el de la vista previa", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    expect(
      screen.getByRole("button", { name: "Editar el texto de la publicación" }),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: /^En cola/ }));
    await screen.findByRole("button", { name: /Estiramientos de cadera/ });
    const area = screen.getByLabelText(ETIQUETA);
    expect(area).toBeDisabled();
    expect((area as HTMLElement).closest(".field")).not.toHaveClass("editable");
    expect(screen.queryByRole("button", { name: "Editar el texto de la publicación" })).toBeNull();
  });

  it("el lápiz de la vista previa lleva el foco al texto de la publicación", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    const aDesplazar = vi.fn();
    Element.prototype.scrollIntoView = aDesplazar;
    await usuario.click(screen.getByRole("button", { name: "Editar el texto de la publicación" }));
    expect(screen.getByLabelText(ETIQUETA)).toHaveFocus();
    expect(aDesplazar).toHaveBeenCalledTimes(1); // acción explícita de la persona: aquí sí se desplaza
  });
});

describe("Bandeja: vista ampliada (escritorio)", () => {
  const tarjeta = () => document.querySelector(".detalle-card") as HTMLElement;

  it("se amplía y se cierra con el botón o con Escape, anunciándose como un diálogo", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    expect(tarjeta()).not.toHaveClass("ampliada");
    expect(screen.queryByRole("dialog")).toBeNull();
    await usuario.click(screen.getByRole("button", { name: AMPLIAR }));
    expect(tarjeta()).toHaveClass("ampliada");
    const dialogo = screen.getByRole("dialog", { name: "Publicación en pantalla completa" });
    expect(dialogo).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("button", { name: SALIR })).toHaveAttribute("aria-expanded", "true");
    expect(document.body.style.overflow).toBe("hidden");
    await usuario.click(screen.getByRole("button", { name: SALIR }));
    expect(tarjeta()).not.toHaveClass("ampliada");
    expect(document.body.style.overflow).not.toBe("hidden");
    await usuario.click(screen.getByRole("button", { name: AMPLIAR }));
    await usuario.keyboard("{Escape}");
    expect(tarjeta()).not.toHaveClass("ampliada");
  });

  it("no se pierde lo que se estaba escribiendo al ampliar ni al cerrar", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    fireEvent.change(screen.getByLabelText(ETIQUETA), {
      target: { value: "Texto a medio escribir" },
    });
    await usuario.click(screen.getByRole("button", { name: AMPLIAR }));
    expect((screen.getByLabelText(ETIQUETA) as HTMLTextAreaElement).value).toBe(
      "Texto a medio escribir",
    );
    await usuario.keyboard("{Escape}");
    expect((screen.getByLabelText(ETIQUETA) as HTMLTextAreaElement).value).toBe(
      "Texto a medio escribir",
    );
  });

  it("una ventana abierta encima se queda con su Escape y la vista ampliada sigue", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    await usuario.click(screen.getByRole("button", { name: AMPLIAR }));
    await usuario.click(screen.getByRole("button", { name: "Rechazar" }));
    const modal = await screen.findByRole("dialog", { name: /Rechazar/ });
    expect(modal).toBeInTheDocument();
    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /Rechazar/ })).toBeNull();
    expect(tarjeta()).toHaveClass("ampliada");
  });
});
