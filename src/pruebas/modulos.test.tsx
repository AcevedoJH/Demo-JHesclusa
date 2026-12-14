// Pestaña «Módulos» de un servidor multiuso (6.4): formularios generados desde el esquema; los secretos no vuelven.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ModulosServidor } from "@/componentes/servidores/ModulosServidor";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

const SECRETO = "TOKEN-SECRETO-DE-TELEGRAM";

function renderizar(soloModulo?: string, onCancelar?: () => void) {
  const fuente = crearFuenteDatosMock(0, { multiuso: true });
  render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ModulosServidor
          servidorId="s-multiuso"
          {...(soloModulo ? { soloModulo } : {})}
          {...(onCancelar ? { onCancelar } : {})}
        />
      </ProveedorDatos>
    </Proveedores>,
  );
  return fuente;
}
/** Con ningún módulo activo solo hay un desplegable: se elige el módulo para ver su tarjeta. */
async function abrir(nombre: string) {
  await userEvent.click(await screen.findByLabelText("Activar más módulos:"));
  await userEvent.click(await screen.findByRole("option", { name: `${nombre} · Sin activar` }));
  return screen.findByRole("form", { name: nombre });
}
const tarjeta = (nombre: string) => screen.getByRole("form", { name: nombre });

beforeEach(() => localStorage.clear());

describe("Módulos del servidor multiuso", () => {
  it("con la función elegida al crear el servidor (un servidor = una función) solo sale esa", async () => {
    renderizar("webhook");
    expect(await screen.findByRole("form", { name: "Webhook saliente" })).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Avisos al móvil" })).toBeNull();
  });

  it("tras activar el módulo elegido en la URL (?modulo=…) ya salen los demás: el desplegable «Activar más módulos»", async () => {
    const u = userEvent.setup();
    renderizar("webhook");
    const f = await screen.findByRole("form", { name: "Webhook saliente" });
    // Mientras está sin activar: modo guiado, un solo módulo y sin desplegable.
    expect(screen.queryByLabelText("Activar más módulos:")).toBeNull();
    await u.type(within(f).getByLabelText("Dirección de destino"), "https://ejemplo.com/hook");
    await u.click(within(f).getByRole("button", { name: "Guardar y activar" }));
    // Ya activo: sigue la URL con el módulo, pero el desplegable con los demás aparece.
    await waitFor(() => expect(screen.getByLabelText("Activar más módulos:")).toBeInTheDocument());
    expect(screen.getByRole("form", { name: "Webhook saliente" })).toBeInTheDocument();
    await u.click(screen.getByLabelText("Activar más módulos:"));
    expect(
      await screen.findByRole("option", { name: "Avisos al móvil · Sin activar" }),
    ).toBeInTheDocument();
  });

  it("genera un formulario por módulo con los campos del esquema; los secretos son contraseñas", async () => {
    renderizar();
    const avisos = await abrir("Avisos al móvil");
    expect(within(avisos).getByLabelText("Token del bot de Telegram")).toHaveAttribute(
      "type",
      "password",
    );
    expect(within(avisos).getByLabelText("ID del chat")).toHaveAttribute("type", "text");
    expect(within(avisos).getByText("Sin activar")).toBeInTheDocument();
    // Solo se ve UNA tarjeta a la vez: el resto de módulos están en el desplegable.
    expect(screen.queryByRole("form", { name: "Webhook saliente" })).toBeNull();
    await abrir("Webhook saliente");
    expect(
      within(tarjeta("Webhook saliente")).getByLabelText("Dirección de destino"),
    ).toHaveAttribute("type", "url");
  });

  it("guarda, activa y NUNCA muestra el secreto guardado; un secreto vacío se conserva", async () => {
    const u = userEvent.setup();
    const fuente = renderizar();
    const f = await abrir("Avisos al móvil");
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
    const f = await abrir("Webhook saliente");
    await u.click(within(f).getByRole("button", { name: "Guardar y activar" }));
    expect(
      await within(f).findAllByText("«Dirección de destino» es obligatorio."),
    ).not.toHaveLength(0);
    expect(within(f).getByText("Sin activar")).toBeInTheDocument();
  });

  it("los canales alternativos se eligen: solo se ven los campos del canal elegido (no los cuatro a la vez)", async () => {
    const u = userEvent.setup();
    renderizar();
    const f = await abrir("Avisos al móvil");
    // Al principio: Telegram, sin los campos de ntfy.
    expect(within(f).getByRole("radio", { name: "Telegram" })).toBeChecked();
    expect(within(f).getByLabelText("Token del bot de Telegram")).toBeInTheDocument();
    expect(within(f).queryByLabelText("Tema secreto (16-64 caracteres)")).toBeNull();
    // Al elegir ntfy: salen los de ntfy y se esconden los de Telegram.
    await u.click(within(f).getByRole("radio", { name: "ntfy" }));
    expect(within(f).getByLabelText("Tema secreto (16-64 caracteres)")).toBeInTheDocument();
    expect(within(f).queryByLabelText("Token del bot de Telegram")).toBeNull();
    expect(within(f).queryByLabelText("ID del chat")).toBeNull();
  });

  it("un módulo sin canales (webhook) no enseña el selector", async () => {
    renderizar("webhook");
    const f = await screen.findByRole("form", { name: "Webhook saliente" });
    expect(within(f).queryByRole("radiogroup")).toBeNull();
  });

  it("«Enviar aviso de prueba» solo sale con el módulo activo y confirma el envío", async () => {
    const u = userEvent.setup();
    renderizar();
    const f = await abrir("Avisos al móvil");
    // Sin activar no hay botón de prueba (no hay nada guardado con qué probar).
    expect(within(f).queryByRole("button", { name: "Enviar aviso de prueba" })).toBeNull();
    await u.type(within(f).getByLabelText("Token del bot de Telegram"), SECRETO);
    await u.type(within(f).getByLabelText("ID del chat"), "123");
    await u.click(within(f).getByRole("button", { name: "Guardar y activar" }));
    await waitFor(() =>
      expect(
        within(tarjeta("Avisos al móvil")).getByRole("button", { name: "Enviar aviso de prueba" }),
      ).toBeInTheDocument(),
    );
    await u.click(
      within(tarjeta("Avisos al móvil")).getByRole("button", { name: "Enviar aviso de prueba" }),
    );
    expect(await screen.findByText(/Aviso de prueba enviado por telegram/)).toBeInTheDocument();
  });

  it("«Detectar mi chat» rellena el identificador con el token escrito; sin token lo explica junto al campo", async () => {
    const u = userEvent.setup();
    renderizar();
    const f = await abrir("Avisos al móvil");
    const boton = within(f).getByRole("button", { name: "Detectar mi chat" });
    // Sin token: el motivo sale junto al campo del token.
    await u.click(boton);
    expect(
      await within(f).findAllByText("«Token del bot de Telegram» es obligatorio."),
    ).not.toHaveLength(0);
    // Con token: el identificador se rellena solo, y no se ha guardado nada.
    await u.type(within(f).getByLabelText("Token del bot de Telegram"), SECRETO);
    await u.click(boton);
    await waitFor(() => expect(within(f).getByLabelText("ID del chat")).toHaveValue("123456789"));
    expect(within(f).getByText("Sin activar")).toBeInTheDocument();
    // Un campo sin ayuda no tiene botón.
    expect(within(f).getAllByRole("button", { name: "Detectar mi chat" })).toHaveLength(1);
  });

  it("«Cancelar» descarta lo escrito, no guarda nada y avisa a la página para salir", async () => {
    const u = userEvent.setup();
    let canceladas = 0;
    renderizar("webhook", () => canceladas++);
    const f = await screen.findByRole("form", { name: "Webhook saliente" });
    const url = within(f).getByLabelText("Dirección de destino");
    await u.type(url, "https://ejemplo.com/hook");
    await u.click(within(f).getByRole("button", { name: "Cancelar" }));
    expect(canceladas).toBe(1);
    expect(url).toHaveValue("");
    expect(within(f).getByText("Sin activar")).toBeInTheDocument();
  });

  it("desactivar pide confirmación y deja el módulo sin activar", async () => {
    const u = userEvent.setup();
    renderizar();
    const f = await abrir("Webhook saliente");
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
