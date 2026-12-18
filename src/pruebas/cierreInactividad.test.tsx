// Session closing due to inactivity in the browser: the warning one minute before, "Stay connected",
// the closing, and that the warning/ping only happen if the person enabled it.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CierrePorInactividad } from "@/componentes/estructura/CierrePorInactividad";
import { AjustesSeguridad } from "@/componentes/cuenta/AjustesSeguridad";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { ProveedorSesion } from "@/datos/sesion";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { CLAVE_MOTIVO_SALIDA, fijarInactividad, inactividadActual } from "@/lib/inactividad";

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
afterEach(() => {
  fijarInactividad(null);
  vi.useRealTimers();
});

describe("Mi cuenta → Seguridad", () => {
  it("por defecto «Nunca»; se puede elegir de 15 min a 24 h y se guarda y se aplica", async () => {
    const usuario = userEvent.setup();
    const { fuente } = renderizar(<AjustesSeguridad />);
    const sel = await screen.findByLabelText("Cerrar la sesión tras un tiempo sin actividad");
    await vi.waitFor(() => expect(sel).toBeEnabled());
    expect(sel).toHaveValue("never");
    expect(Array.from((sel as HTMLSelectElement).options).map((o) => o.textContent)).toEqual([
      "Nunca (la sesión dura 7 días)",
      "15 minutos",
      "30 minutos",
      "1 hora",
      "8 horas",
      "12 horas",
      "24 horas",
    ]);
    await usuario.selectOptions(sel, "60");
    await vi.waitFor(async () =>
      expect((await fuente.ajustes.obtener()).seguridad.cierreInactividadMin).toBe(60),
    );
    expect(inactividadActual()).toBe(60);
    await usuario.selectOptions(sel, "never");
    await vi.waitFor(() => expect(inactividadActual()).toBeNull());
  });
});

describe("CierrePorInactividad", () => {
  it("sin la opción activada no avisa ni cierra nunca", async () => {
    vi.useFakeTimers();
    renderizar(<CierrePorInactividad />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60 * 60_000);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sessionStorage.getItem(CLAVE_MOTIVO_SALIDA)).toBeNull();
  });

  it("avisa un minuto antes, «Seguir conectado» renueva el plazo y, sin actividad, cierra la sesión", async () => {
    vi.useFakeTimers();
    const { fuente } = renderizar(<CierrePorInactividad />);
    const ping = vi.spyOn(fuente.ajustes, "registrarActividad");
    await act(async () => {
      fijarInactividad(15);
    });
    expect(ping).toHaveBeenCalledTimes(1); // on enabling it counts as activity
    // At 14 min little is left: the warning appears.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(14 * 60_000 + 10_000);
    });
    const aviso = screen.getByRole("dialog", { name: "¿Sigues ahí?" });
    expect(aviso).toHaveTextContent(/en \d+ segundos/);
    // Stay connected: it disappears and the deadline starts over.
    await act(async () => {
      screen.getAllByRole("button", { name: "Seguir conectado" })[0]!.click();
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    // Touching nothing until 15 min pass: it closes and leaves the reason for the sign-in screen.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15 * 60_000 + 10_000);
    });
    expect(sessionStorage.getItem(CLAVE_MOTIVO_SALIDA)).toBe("idle");
    expect(sessionStorage.getItem("jah-sesion-demo")).toBeNull();
  });

  it("la actividad de otra pestaña (localStorage) también cuenta", async () => {
    vi.useFakeTimers();
    renderizar(<CierrePorInactividad />);
    await act(async () => {
      fijarInactividad(15);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(13 * 60_000);
      localStorage.setItem("jah-ultima-actividad", String(Date.now()));
      await vi.advanceTimersByTimeAsync(10 * 60_000);
    });
    expect(sessionStorage.getItem(CLAVE_MOTIVO_SALIDA)).toBeNull();
  });
});
