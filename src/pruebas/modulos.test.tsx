// Pestaña «Módulos» de un servidor multiuso (6.4): formularios generados desde el esquema; los secretos no vuelven.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ModulosServidor } from "@/componentes/servidores/ModulosServidor";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

const SECRETO = "TOKEN-SECRETO-DE-TELEGRAM";

function renderizar(soloModulo?: string) {
  const fuente = crearFuenteDatosMock(0, { multiuso: true });
  render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ModulosServidor servidorId="s-multiuso" {...(soloModulo ? { soloModulo } : {})} />
      </ProveedorDatos>
    </Proveedores>,
  );
  return fuente;
}
const tarjeta = (nombre: string) => screen.getByRole("form", { name: nombre });

beforeEach(() => localStorage.clear());

describe("Módulos del servidor multiuso", () => {
  it("con la función elegida al crear el servidor (un servidor = una función) solo sale esa", async () => {
    renderizar("webhook");
    expect(await screen.findByRole("form", { name: "Webhook saliente" })).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Avisos al móvil" })).toBeNull();
  });

  it("genera un formulario por módulo con los campos del esquema; los secretos son contraseñas", async () => {
    renderizar();
    const avisos = await screen.findByRole("form", { name: "Avisos al móvil" });
    expect(within(avisos).getByLabelText("Token del bot de Telegram")).toHaveAttribute(
      "type",
      "password",
    );
    expect(within(avisos).getByLabelText("ID del chat")).toHaveAttribute("type", "text");
    expect(
      within(tarjeta("Webhook saliente")).getByLabelText("Dirección de destino"),
    ).toHaveAttribute("type", "url");
    expect(within(avisos).getByText("Sin activar")).toBeInTheDocument();
  });

  it("guarda, activa y NUNCA muestra el secreto guardado; un secreto vacío se conserva", async () => {
    const u = userEvent.setup();
    const fuente = renderizar();
    const f = await screen.findByRole("form", { name: "Avisos al móvil" });
    await u.type(within(f).getByLabelText("Token del bot de Telegram"), SECRETO);
    await u.type(within(f).getByLabelText("ID del chat"), "123");
    await u.click(within(f).getByRole("button", { name: "Guardar y activar" }));
    expect(await screen.findByText("Módulo guardado")).toBeInTheDocument();
    await waitFor(() =>
      expect(within(tarjeta("Avisos al móvil")).getByText("Activo")).toBeInTheDocument(),
    );
    const despues = tarjeta("Avisos al móvil");
    expect(within(despues).getByLabelText("Token del bot de Telegram")).toHaveValue("");
    expect(within(despues).getByText(/Hay uno guardado/)).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(SECRETO);
    expect(JSON.stringify(await fuente.servidores.modulos("s-multiuso", "es"))).not.toContain(
      SECRETO,
    );
    // Cambiar solo el chat conserva el secreto (no se reenvía).
    await u.clear(within(despues).getByLabelText("ID del chat"));
    await u.type(within(despues).getByLabelText("ID del chat"), "456");
    await u.click(within(despues).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() =>
      expect(within(tarjeta("Avisos al móvil")).getByLabelText("ID del chat")).toHaveValue("456"),
    );
    expect(within(tarjeta("Avisos al móvil")).getByText(/Hay uno guardado/)).toBeInTheDocument();
  });

  it("un campo obligatorio vacío se explica junto al campo y no activa el módulo", async () => {
    const u = userEvent.setup();
    renderizar();
    const f = await screen.findByRole("form", { name: "Webhook saliente" });
    await u.click(within(f).getByRole("button", { name: "Guardar y activar" }));
    expect(
      await within(f).findAllByText("«Dirección de destino» es obligatorio."),
    ).not.toHaveLength(0);
    expect(within(f).getByText("Sin activar")).toBeInTheDocument();
  });

  it("desactivar pide confirmación y deja el módulo sin activar", async () => {
    const u = userEvent.setup();
    renderizar();
    const f = await screen.findByRole("form", { name: "Webhook saliente" });
    await u.type(within(f).getByLabelText("Dirección de destino"), "https://ejemplo.com/hook");
    await u.click(within(f).getByRole("button", { name: "Guardar y activar" }));
    await waitFor(() =>
      expect(within(tarjeta("Webhook saliente")).getByText("Activo")).toBeInTheDocument(),
    );
    await u.click(within(tarjeta("Webhook saliente")).getByRole("button", { name: "Desactivar" }));
    const dialogo = await screen.findByRole("dialog");
    await u.click(within(dialogo).getByRole("button", { name: "Desactivar" }));
    await waitFor(() =>
      expect(within(tarjeta("Webhook saliente")).getByText("Sin activar")).toBeInTheDocument(),
    );
    expect(within(tarjeta("Webhook saliente")).getByLabelText("Dirección de destino")).toHaveValue(
      "",
    );
  });
});
