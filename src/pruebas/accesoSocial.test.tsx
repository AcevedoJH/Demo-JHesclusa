// Botones de entrada con Google, Microsoft y GitHub (BE-15, paso 4) y su aviso legal.
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccesoSocial, irA } from "@/componentes/estructura/AccesoSocial";
import { crearFuenteDatosMock } from "@/datos/mock";
import { Proveedores } from "@/componentes/estructura/Proveedores";

/** Fuente de demostración con proveedores «activos» (la real los pide al servidor). */
function fuenteConProveedores(activos: ("google" | "microsoft" | "github")[]) {
  const fuente = crearFuenteDatosMock(0);
  fuente.acceso.proveedoresSociales = async () => activos;
  fuente.acceso.iniciarSocial = vi.fn(async (p) => `https://proveedor.example/${p}`);
  return fuente;
}

function renderizar(fuente = crearFuenteDatosMock(0)) {
  return render(
    <Proveedores fuente={fuente}>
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

  it("un proveedor sin activar en el servidor avisa de que todavía no está disponible", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Continuar con Google" }));
    expect(await screen.findByText(/todavía no está activado/)).toBeInTheDocument();
  });

  it("un proveedor activo pide la dirección al servidor y lleva allí al navegador", async () => {
    const usuario = userEvent.setup();
    const ir = vi.spyOn(irA, "ir").mockImplementation(() => undefined);
    const fuente = fuenteConProveedores(["google"]);
    renderizar(fuente);
    const boton = screen.getByRole("button", { name: "Continuar con Google" });
    await waitFor(() => expect(boton).toBeEnabled());
    await usuario.click(boton);
    await waitFor(() => expect(ir).toHaveBeenCalledWith("https://proveedor.example/google"));
    expect(fuente.acceso.iniciarSocial).toHaveBeenCalledWith("google", "login");
    ir.mockRestore();
  });
});
