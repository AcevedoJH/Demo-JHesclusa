// Segunda confirmación (con «No volver a mostrar esta ventana») y su ajuste en «Ajustes».
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { PaginaPreferencias } from "@/componentes/servidores/PaginaPreferencias";
import { PaginaTokens } from "@/componentes/servidores/PaginaTokens";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

function renderizar(pantalla: ReactNode, fuente: FuenteDatos) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>{pantalla}</ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => localStorage.clear());

describe("segunda confirmación al revocar un token", () => {
  it("al cancelar no se revoca; la casilla «No volver a mostrar» desactiva la ventana y se guarda", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    renderizar(<PaginaTokens />, fuente);
    // Cancelar: el token sigue activo.
    await usuario.click(await screen.findByRole("button", { name: /Revocar: Claude Code/ }));
    const v1 = await screen.findByRole("dialog", { name: "Revocar token" });
    expect(
      within(v1).getByRole("checkbox", { name: "No volver a mostrar esta ventana" }),
    ).not.toBeChecked();
    await usuario.click(within(v1).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog", { name: "Revocar token" })).toBeNull();
    expect(screen.getByRole("button", { name: /Revocar: Claude Code/ })).toBeInTheDocument();
    // Confirmar marcando «No volver a mostrar»: se revoca y se guarda la preferencia.
    await usuario.click(screen.getByRole("button", { name: /Revocar: Claude Code/ }));
    const v2 = await screen.findByRole("dialog", { name: "Revocar token" });
    await usuario.click(
      within(v2).getByRole("checkbox", { name: "No volver a mostrar esta ventana" }),
    );
    await usuario.click(within(v2).getByRole("button", { name: "Revocar" }));
    expect(await screen.findByText("Token revocado")).toBeInTheDocument();
    await waitFor(async () =>
      expect((await fuente.ajustes.obtener()).confirmaciones.revocarToken).toBe(false),
    );
    // Las demás acciones siguen pidiendo confirmación.
    expect((await fuente.ajustes.obtener()).confirmaciones.revocarInvitacion).toBe(true);
  });

  it("con la confirmación desactivada, revocar es directo; en Preferencias se puede volver a activar", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    await fuente.ajustes.guardar({ confirmaciones: { revocarToken: false } });
    // Los tokens y las preferencias son páginas distintas que comparten los mismos ajustes guardados.
    const tokens = renderizar(<PaginaTokens />, fuente);
    await usuario.click(await screen.findByRole("button", { name: /Revocar: Claude Code/ }));
    expect(await screen.findByText("Token revocado")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Revocar token" })).toBeNull();
    tokens.unmount();
    // Reactivar la confirmación en Preferencias → «Confirmaciones».
    renderizar(<PaginaPreferencias />, fuente);
    const casilla = await screen.findByRole("checkbox", { name: "Al revocar un token de gateway" });
    await waitFor(() => expect(casilla).not.toBeChecked());
    await usuario.click(casilla);
    expect(await screen.findByText("Preferencia guardada")).toBeInTheDocument();
    expect(casilla).toBeChecked();
    expect((await fuente.ajustes.obtener()).confirmaciones.revocarToken).toBe(true);
  });

  it("la tarjeta de Preferencias ofrece solo las acciones que se pueden deshacer y avisa de las que siempre confirman", async () => {
    renderizar(<PaginaPreferencias />, crearFuenteDatosMock(0));
    const tarjeta = (await screen.findByRole("heading", { name: "Confirmaciones" })).closest(
      "div",
    )!;
    expect(within(tarjeta).getAllByRole("checkbox")).toHaveLength(4);
    expect(tarjeta).toHaveTextContent("Al desconectar un servidor MCP");
    expect(tarjeta).toHaveTextContent("siempre piden confirmación");
  });
});
