// Caducidad por defecto de tokens nuevos (punto 9): la tarjeta de Preferencias la guarda y el formulario la usa.
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { AjustesTokens } from "@/componentes/servidores/AjustesTokens";
import { PaginaTokens } from "@/componentes/servidores/PaginaTokens";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { CODIGO_2FA_DEMO } from "@/datos/mock/cuenta";
import { ProveedorSesion } from "@/datos/sesion";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/settings/tokens",
  useSearchParams: () => new URLSearchParams(),
}));

function renderizar(pantalla: ReactNode, fuente: FuenteDatos) {
  render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorSesion>{pantalla}</ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}
async function fuenteCon2FA(): Promise<FuenteDatos> {
  const fuente = crearFuenteDatosMock(0);
  await fuente.cuenta.iniciarDosFactores("cualquiera");
  await fuente.cuenta.confirmarDosFactores(CODIGO_2FA_DEMO);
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

describe("Caducidad por defecto de tokens nuevos", () => {
  it("el formulario de un token de gateway nuevo se rellena con lo guardado en la cuenta", async () => {
    const usuario = userEvent.setup();
    const fuente = await fuenteCon2FA();
    await fuente.ajustes.guardar({ tokens: { gatewayDias: 180, gatewayAvisoDias: 14 } });
    renderizar(<PaginaTokens />, fuente);
    await usuario.click(await screen.findByRole("button", { name: "+ Nuevo token" }));
    const modal = await screen.findByRole("dialog", { name: "Nuevo token de gateway" });
    await waitFor(() => expect(within(modal).getByLabelText("Caduca en")).toHaveValue("180"));
    expect(within(modal).getByRole("checkbox", { name: /Avísame/ })).toBeChecked();
    expect(within(modal).getByLabelText("Antelación del aviso")).toHaveValue("14");
  });

  it("sin nada guardado sigue siendo 3 meses y sin aviso", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaTokens />, await fuenteCon2FA());
    await usuario.click(await screen.findByRole("button", { name: "+ Nuevo token" }));
    const modal = await screen.findByRole("dialog", { name: "Nuevo token de gateway" });
    expect(await within(modal).findByLabelText("Caduca en")).toHaveValue("90");
    expect(within(modal).getByRole("checkbox", { name: /Avísame/ })).not.toBeChecked();
  });

  it("la tarjeta de Preferencias guarda los valores (incluido «no caduca» y Instagram)", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    renderizar(<AjustesTokens />, fuente);
    const gateway = await screen.findByLabelText("Caduca en");
    await waitFor(() => expect(gateway).toBeEnabled());
    await usuario.selectOptions(gateway, "never");
    await usuario.selectOptions(screen.getByLabelText("Válido por"), "90");
    await usuario.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(async () =>
      expect((await fuente.ajustes.obtener()).tokens).toEqual({
        gatewayDias: null,
        gatewayAvisoDias: null,
        instagramDias: 90,
      }),
    );
  });
});
