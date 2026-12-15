// «Cuentas vinculadas» de Mi cuenta (BE-15, paso 4): vincular y desvincular con la contraseña, y la vuelta del proveedor.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { irA } from "@/componentes/estructura/AccesoSocial";
import { CuentasVinculadasTarjeta } from "@/componentes/cuenta/CuentasVinculadas";
import { CLAVE_INCORRECTA_DEMO } from "@/datos/mock/cuenta";
import { crearFuenteDatosMock } from "@/datos/mock";
import type { FuenteDatos } from "@/datos/fuente";

function renderizar(fuente: FuenteDatos = crearFuenteDatosMock(0)) {
  return render(
    <Proveedores fuente={fuente}>
      <CuentasVinculadasTarjeta />
    </Proveedores>,
  );
}
const fila = (p: string) => document.querySelector(`li[data-proveedor="${p}"]`) as HTMLElement;
/** Espera a que la fila exista (la tarjeta carga la lista del servidor). */
const esperarFila = (p: string) =>
  waitFor(() => {
    const f = document.querySelector(`li[data-proveedor="${p}"]`);
    if (!f) throw new Error("sin fila");
    return f as HTMLElement;
  });

beforeEach(() => {
  sessionStorage.clear();
  window.history.replaceState(null, "", "/settings/account");
});

describe("Cuentas vinculadas", () => {
  it("lista los tres proveedores y, sin ninguna vinculada, lo dice", async () => {
    renderizar();
    expect(await screen.findByText("No tienes ninguna cuenta vinculada.")).toBeInTheDocument();
    for (const p of ["google", "microsoft", "github"])
      expect(within(fila(p)).getByRole("button", { name: "Vincular" })).toBeEnabled();
  });

  it("vincular pide la contraseña; una mala no vincula y la buena sí (demostración: sin salir de la página)", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(
      await within(await esperarFila("google")).findByRole("button", { name: "Vincular" }),
    );
    const ventana = await screen.findByRole("dialog", { name: "Vincular Google" });
    await usuario.type(within(ventana).getByLabelText("Contraseña"), CLAVE_INCORRECTA_DEMO);
    await usuario.click(within(ventana).getByRole("button", { name: "Ir a Google" }));
    expect(await within(ventana).findByRole("alert")).toHaveTextContent(/contraseña/i);
    await usuario.clear(within(ventana).getByLabelText("Contraseña"));
    await usuario.type(within(ventana).getByLabelText("Contraseña"), "una-clave-larga-1");
    await usuario.click(within(ventana).getByRole("button", { name: "Ir a Google" }));
    await waitFor(() =>
      expect(
        within(fila("google")).getByRole("button", { name: "Desvincular" }),
      ).toBeInTheDocument(),
    );
    expect(within(fila("google")).getByText(/Aún no has entrado con ella/)).toBeInTheDocument();
  });

  it("con la fuente real, vincular lleva al navegador a la dirección del proveedor", async () => {
    const usuario = userEvent.setup();
    const ir = vi.spyOn(irA, "ir").mockImplementation(() => undefined);
    const fuente = crearFuenteDatosMock(0);
    fuente.cuenta.iniciarVinculo = async () => "https://proveedor.example/github";
    renderizar(fuente);
    await usuario.click(
      await within(await esperarFila("github")).findByRole("button", { name: "Vincular" }),
    );
    const ventana = await screen.findByRole("dialog", { name: "Vincular GitHub" });
    await usuario.type(within(ventana).getByLabelText("Contraseña"), "una-clave-larga-1");
    await usuario.click(within(ventana).getByRole("button", { name: "Ir a GitHub" }));
    await waitFor(() => expect(ir).toHaveBeenCalledWith("https://proveedor.example/github"));
    ir.mockRestore();
  });

  it("desvincular pide la contraseña y deja el proveedor libre otra vez", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    await fuente.cuenta.iniciarVinculo("github", "una-clave-larga-1");
    renderizar(fuente);
    await usuario.click(
      await within(await esperarFila("github")).findByRole("button", {
        name: "Desvincular",
      }),
    );
    const ventana = await screen.findByRole("dialog", { name: "Desvincular GitHub" });
    await usuario.type(within(ventana).getByLabelText("Contraseña"), "una-clave-larga-1");
    await usuario.click(within(ventana).getByRole("button", { name: "Desvincular" }));
    await waitFor(() =>
      expect(within(fila("github")).getByRole("button", { name: "Vincular" })).toBeInTheDocument(),
    );
  });

  it("un proveedor sin activar en el servidor sale como «Aún no disponible» y no se puede vincular", async () => {
    const fuente = crearFuenteDatosMock(0);
    const original = fuente.cuenta.cuentasVinculadas.bind(fuente.cuenta);
    fuente.cuenta.cuentasVinculadas = async () => ({
      ...(await original()),
      disponibles: ["google"],
    });
    renderizar(fuente);
    await esperarFila("microsoft");
    expect(within(fila("microsoft")).getByText("Aún no disponible")).toBeInTheDocument();
    expect(within(fila("microsoft")).getByRole("button", { name: "Vincular" })).toBeDisabled();
    expect(within(fila("google")).getByRole("button", { name: "Vincular" })).toBeEnabled();
  });

  it("al volver del proveedor muestra el resultado (?social=vinculada) y limpia la dirección", async () => {
    window.history.replaceState(null, "", "/settings/account?social=vinculada");
    renderizar();
    expect(
      await screen.findByText(/Cuenta vinculada\. Te hemos enviado un aviso/),
    ).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("si la cuenta ya tiene otra de ese proveedor, lo explica", async () => {
    window.history.replaceState(null, "", "/settings/account?social=ya_tiene_proveedor");
    renderizar();
    expect(await screen.findByText(/Desvincula primero la anterior/)).toBeInTheDocument();
  });
});
