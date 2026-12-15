import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CampoFechaHora } from "@/componentes/ui/CampoFechaHora";
import { Proveedores } from "@/componentes/estructura/Proveedores";

describe("CampoFechaHora", () => {
  it("«Aceptar» quita el foco del campo (cierra el calendario del navegador)", async () => {
    render(
      <Proveedores>
        <CampoFechaHora etiqueta="Fecha" value="2026-12-20T10:00" onChange={() => {}} />
      </Proveedores>,
    );
    const campo = screen.getByLabelText("Fecha");
    campo.focus();
    expect(campo).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: /aceptar|ok/i }));
    expect(campo).not.toHaveFocus();
  });

  it("deshabilitado no muestra el botón", () => {
    render(
      <Proveedores>
        <CampoFechaHora etiqueta="Fecha" value="" disabled onChange={() => {}} />
      </Proveedores>,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });
});
