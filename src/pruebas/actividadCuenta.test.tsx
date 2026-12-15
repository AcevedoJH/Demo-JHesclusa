// «Actividad de mi cuenta» y aviso de dispositivo nuevo (punto 10), en Mi cuenta → Seguridad.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { ActividadMiCuenta } from "@/componentes/cuenta/ActividadMiCuenta";
import { AjustesSeguridad } from "@/componentes/cuenta/AjustesSeguridad";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { ProveedorSesion } from "@/datos/sesion";

function renderizar(pantalla: React.ReactNode, fuente = crearFuenteDatosMock(0)) {
  return {
    fuente,
    ...render(
      <Proveedores>
        <ProveedorDatos fuente={fuente}>
          <ProveedorSesion>{pantalla}</ProveedorSesion>
        </ProveedorDatos>
      </Proveedores>,
    ),
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem(
    "jah-sesion-demo",
    JSON.stringify({ correo: "titular@ejemplo.com", rol: "owner" }),
  );
});

describe("aviso de dispositivo nuevo", () => {
  it("viene activado, se apaga y se enciende, y se guarda en la cuenta", async () => {
    const usuario = userEvent.setup();
    const { fuente } = renderizar(<AjustesSeguridad />);
    const sw = await screen.findByRole("switch", {
      name: "Avisarme por correo cuando se entre desde un dispositivo nuevo",
    });
    await screen.findByText(/Recomendado/);
    await vi_esperarActivo(sw);
    expect(sw).toHaveAttribute("aria-checked", "true");
    await usuario.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect((await fuente.ajustes.obtener()).seguridad.avisoDispositivoNuevo).toBe(false);
    await usuario.click(sw);
    expect((await fuente.ajustes.obtener()).seguridad.avisoDispositivoNuevo).toBe(true);
  });
});

async function vi_esperarActivo(el: HTMLElement) {
  const { waitFor } = await import("@testing-library/react");
  await waitFor(() => expect(el).toBeEnabled());
}

describe("Actividad de mi cuenta", () => {
  it("no carga nada hasta pulsar; luego lista acciones en lenguaje claro, sin IP, y se oculta", async () => {
    const usuario = userEvent.setup();
    renderizar(<ActividadMiCuenta />);
    expect(screen.queryByRole("list")).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Ver mi actividad reciente" }));
    const lista = await screen.findByRole("list", { name: "Actividad de mi cuenta" });
    expect(within(lista).getByText(/Entrada desde un dispositivo nuevo/)).toBeInTheDocument();
    expect(within(lista).getByText(/Token de conexión creado/)).toBeInTheDocument();
    expect(screen.getByText(/no incluye direcciones IP/)).toBeInTheDocument();
    expect(lista.textContent).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
    await usuario.click(screen.getByRole("button", { name: "Ocultar" }));
    expect(screen.queryByRole("list")).toBeNull();
  });
});
