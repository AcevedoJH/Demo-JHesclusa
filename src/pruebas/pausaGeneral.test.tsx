// Pausa general («modo vacaciones», punto 5): la tarjeta de Preferencias y la franja de aviso que dura mientras está activa.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvisoPausaGeneral } from "@/componentes/estructura/AvisoPausaGeneral";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { AjustesPausa } from "@/componentes/servidores/AjustesPausa";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { ProveedorSesion } from "@/datos/sesion";
import { fijarPausaGeneral } from "@/lib/pausaGeneral";

function renderizar(pantalla: React.ReactNode) {
  const fuente = crearFuenteDatosMock(0);
  render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorSesion>{pantalla}</ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
  return fuente;
}

beforeEach(() => {
  sessionStorage.setItem(
    "jah-sesion-demo",
    JSON.stringify({ correo: "titular@ejemplo.com", rol: "owner" }),
  );
});
afterEach(() => fijarPausaGeneral({ activa: false, hasta: null }));

describe("Pausa general", () => {
  it("se enciende y apaga con el interruptor, se puede poner fecha y aparece la franja", async () => {
    const usuario = userEvent.setup();
    const fuente = renderizar(
      <>
        <AjustesPausa />
        <AvisoPausaGeneral />
      </>,
    );
    const sw = await screen.findByRole("switch", { name: "Pausa general" });
    await vi.waitFor(() => expect(sw).toBeEnabled());
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByTestId("aviso-pausa-general")).toBeNull();
    expect(screen.queryByLabelText(/Hasta el/)).toBeNull();

    await usuario.click(sw);
    expect(await screen.findByTestId("aviso-pausa-general")).toBeInTheDocument();
    expect((await fuente.ajustes.obtener()).pausa).toEqual({ activa: true, hasta: null });

    const fecha = await screen.findByLabelText(/Hasta el/);
    await usuario.type(fecha, "2099-01-05");
    await vi.waitFor(async () =>
      expect((await fuente.ajustes.obtener()).pausa.hasta).toBe("2099-01-05"),
    );
    expect(await screen.findByText(/hasta el 2099-01-05/)).toBeInTheDocument();

    // «Reanudar» de la franja la quita y olvida la fecha.
    await usuario.click(screen.getByRole("button", { name: "Reanudar" }));
    await vi.waitFor(async () =>
      expect((await fuente.ajustes.obtener()).pausa).toEqual({ activa: false, hasta: null }),
    );
    expect(screen.queryByTestId("aviso-pausa-general")).toBeNull();
    expect(sw).toHaveAttribute("aria-checked", "false");
  });
});
