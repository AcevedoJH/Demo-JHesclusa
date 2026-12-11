// El «ojito» de las contraseñas: todo Campo type=password lo lleva, empieza oculto y se alterna a mano.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Campo } from "@/componentes/ui/Campo";
import { Proveedores } from "@/componentes/estructura/Proveedores";

beforeEach(() => localStorage.clear());

describe("Campo de contraseña con ojito", () => {
  it("empieza oculto y el ojito lo muestra y lo vuelve a ocultar", async () => {
    const usuario = userEvent.setup();
    render(
      <Proveedores>
        <Campo etiqueta="Contraseña" type="password" defaultValue="abc123" />
      </Proveedores>,
    );
    const campo = screen.getByLabelText("Contraseña");
    expect(campo).toHaveAttribute("type", "password");
    await usuario.click(screen.getByRole("button", { name: "Mostrar la contraseña" }));
    expect(campo).toHaveAttribute("type", "text");
    expect(campo).toHaveValue("abc123");
    expect(screen.getByRole("button", { name: "Ocultar la contraseña" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await usuario.click(screen.getByRole("button", { name: "Ocultar la contraseña" }));
    expect(campo).toHaveAttribute("type", "password");
  });

  it("los campos que no son contraseña no llevan ojito", () => {
    render(
      <Proveedores>
        <Campo etiqueta="Correo" type="email" />
      </Proveedores>,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("el ojito no envía el formulario", async () => {
    const usuario = userEvent.setup();
    let enviado = false;
    render(
      <Proveedores>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            enviado = true;
          }}
        >
          <Campo etiqueta="Contraseña" type="password" />
        </form>
      </Proveedores>,
    );
    await usuario.click(screen.getByRole("button", { name: "Mostrar la contraseña" }));
    expect(enviado).toBe(false);
  });
});
