// Theme and language in the account: on entering, what is stored is applied and on changing them they are stored.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { SincronizarAspecto } from "@/componentes/estructura/SincronizarAspecto";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { ProveedorSesion } from "@/datos/sesion";
import { usePreferencias } from "@/i18n/proveedor";

function Estado() {
  const { tema, idioma } = usePreferencias();
  return <p data-testid="estado">{`${tema}|${idioma}`}</p>;
}
function renderizar(fuente = crearFuenteDatosMock(0)) {
  render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorSesion>
          <SincronizarAspecto />
          <Preferencias variante="completo" />
          <Estado />
        </ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
  return fuente;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem(
    "jah-sesion-demo",
    JSON.stringify({ correo: "titular@ejemplo.com", rol: "owner" }),
  );
});

describe("Aspecto en la cuenta", () => {
  it("lo guardado en la cuenta se aplica al entrar, aunque este dispositivo tenga otra cosa", async () => {
    const fuente = crearFuenteDatosMock(0);
    await fuente.ajustes.guardar({ aspecto: { tema: "dark", idioma: "en" } });
    renderizar(fuente);
    await vi.waitFor(() => expect(screen.getByTestId("estado")).toHaveTextContent("dark|en"));
  });

  it("sin nada en la cuenta se respeta el dispositivo y no se sube nada hasta que la persona cambie algo", async () => {
    localStorage.setItem("jah-lang", "en");
    const usuario = userEvent.setup();
    const fuente = renderizar();
    await vi.waitFor(() => expect(screen.getByTestId("estado")).toHaveTextContent("system|en"));
    expect((await fuente.ajustes.obtener()).aspecto).toEqual({ tema: null, idioma: null });
    await usuario.click(screen.getByRole("radio", { name: "Dark" }));
    await vi.waitFor(async () =>
      expect((await fuente.ajustes.obtener()).aspecto).toEqual({ tema: "dark", idioma: null }),
    );
  });
});
