// Botones de entrada con Google, Microsoft y GitHub (solo interfaz) y su aviso legal.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccesoSocial } from "@/componentes/estructura/AccesoSocial";
import { Proveedores } from "@/componentes/estructura/Proveedores";

function renderizar() {
  return render(
    <Proveedores>
      <AccesoSocial />
    </Proveedores>,
  );
}

describe("entrar con un proveedor", () => {
  it("ofrece Google, Microsoft y GitHub (y no Apple)", () => {
    renderizar();
    expect(screen.getByRole("button", { name: "Continuar con Google" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuar con Microsoft" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuar con GitHub" })).toBeInTheDocument();
    expect(screen.queryByText(/Apple/)).toBeNull();
  });

  it("muestra, antes de pulsar, qué se acepta y qué datos se reciben, con enlaces a los textos legales", () => {
    renderizar();
    expect(
      screen.getByText(/Recibimos solo tu nombre y tu correo verificado/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Términos de uso" })).toHaveAttribute(
      "href",
      "/legal/terminos",
    );
    expect(screen.getByRole("link", { name: "Política de privacidad" })).toHaveAttribute(
      "href",
      "/legal/privacidad",
    );
  });

  it("de momento avisa de que el acceso se conectará con el servidor", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(screen.getByRole("button", { name: "Continuar con Google" }));
    expect(await screen.findByText(/Disponible cuando se conecte el servidor/)).toBeInTheDocument();
  });
});
