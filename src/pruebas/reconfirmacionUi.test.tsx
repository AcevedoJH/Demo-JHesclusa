// Reconfirmación de un servidor externo que cambió sus herramientas (BE-6, paso 6.6): fuente de ejemplo, insignia
// en la lista, aviso en la página y ventana de reconfirmación (con la declaración de confianza).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { PaginaServidor } from "@/componentes/servidores/PaginaServidor";
import { Servidores } from "@/componentes/servidores/Servidores";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { ErrorFuente } from "@/datos/errores";
import { ProveedorSesion } from "@/datos/sesion";
import { crearFuenteDatosMock } from "@/datos/mock";
import { CODIGO_2FA_DEMO } from "@/datos/mock/cuenta";
import { crearFuenteServidoresMock } from "@/datos/mock/servidores";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/servers/s-notas",
  useSearchParams: () => new URLSearchParams(),
}));

const TITULAR = { correo: "titular@ejemplo.com", nombre: "Titular", rol: "owner", permisos: [] };

async function fuenteCambiada(): Promise<FuenteDatos> {
  const fuente = crearFuenteDatosMock(0, { externoCambiado: true });
  await fuente.cuenta.iniciarDosFactores("cualquiera");
  await fuente.cuenta.confirmarDosFactores(CODIGO_2FA_DEMO);
  return fuente;
}

function renderizar(pantalla: ReactNode, fuente: FuenteDatos) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorSesion>{pantalla}</ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem("jah-sesion-demo", JSON.stringify(TITULAR));
});

describe("fuente de ejemplo", () => {
  it("sin la opción NO añade el servidor que cambió (las demás pruebas cuentan servidores)", async () => {
    const f = crearFuenteServidoresMock({ latenciaMs: 0 });
    expect((await f.listar()).some((s) => s.id === "s-notas")).toBe(false);
  });

  it("revisarCambios enseña solo nombres; reconfirmar quita la marca y sube la versión", async () => {
    const f = crearFuenteServidoresMock({ latenciaMs: 0, externoCambiado: true });
    const cambios = await f.revisarCambios("s-notas");
    expect(cambios).toMatchObject({
      requiere: true,
      anadidas: ["exportar_todo"],
      quitadas: ["buscar"],
      modificadas: ["leer_nota"],
    });
    await expect(
      f.reconfirmar("s-notas", { clave: "incorrecta", idioma: "es" }),
    ).rejects.toMatchObject({
      codigo: "clave",
    });
    const antes = (await f.listar()).find((s) => s.id === "s-notas")!;
    const despues = await f.reconfirmar("s-notas", { clave: "buena", idioma: "es" });
    expect(despues.requiereReconfirmacion).toBe(false);
    expect(despues.version).toBe(antes.version + 1);
    // Ya no hace falta: otro intento es un error de estado.
    await expect(f.reconfirmar("s-notas", { clave: "buena", idioma: "es" })).rejects.toBeInstanceOf(
      ErrorFuente,
    );
  });

  it("no se puede revisar un servidor de la plataforma", async () => {
    const f = crearFuenteServidoresMock({ latenciaMs: 0, externoCambiado: true });
    await expect(f.revisarCambios("s-instagram")).rejects.toMatchObject({ codigo: "no_existe" });
  });
});

describe("lista y página del servidor", () => {
  it("la lista marca con «Reconfirmar» el servidor que cambió", async () => {
    renderizar(<Servidores />, await fuenteCambiada());
    const fila = (await screen.findByText("Notas externas")).closest("tr")!;
    expect(within(fila).getByText("Reconfirmar")).toBeInTheDocument();
  });

  it("el flujo completo: ver qué cambió, aceptar con casilla y contraseña, y el aviso desaparece", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaServidor id="s-notas" />, await fuenteCambiada());
    expect(await screen.findByText(/ha cambiado sus herramientas/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Ver qué cambió y reconfirmar" }));
    const modal = await screen.findByRole("dialog", { name: "Reconfirmar servidor externo" });
    expect(await within(modal).findByText("exportar_todo")).toBeInTheDocument();
    expect(within(modal).getByText("buscar")).toBeInTheDocument();
    expect(within(modal).getByText("leer_nota")).toBeInTheDocument();
    expect(modal).toHaveTextContent("quedan BLOQUEADAS");
    const aceptar = within(modal).getByRole("button", { name: "Reconfirmar" });
    const casilla = within(modal).getByRole("checkbox");
    expect(casilla).not.toBeChecked();
    expect(aceptar).toBeDisabled();
    await usuario.click(casilla);
    expect(aceptar).toBeDisabled(); // falta la contraseña
    await usuario.type(
      within(modal).getByLabelText("Confirma con tu contraseña para firmar la declaración"),
      "mi-clave",
    );
    expect(aceptar).toBeEnabled();
    await usuario.click(aceptar);
    expect(await screen.findByText("Servidor reconfirmado")).toBeInTheDocument();
    expect(screen.queryByText(/ha cambiado sus herramientas/)).toBeNull();
  });

  it("con la contraseña incorrecta lo dice y no cierra la ventana", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaServidor id="s-notas" />, await fuenteCambiada());
    await usuario.click(
      await screen.findByRole("button", { name: "Ver qué cambió y reconfirmar" }),
    );
    const modal = await screen.findByRole("dialog", { name: "Reconfirmar servidor externo" });
    await within(modal).findByText("exportar_todo");
    await usuario.click(within(modal).getByRole("checkbox"));
    await usuario.type(
      within(modal).getByLabelText("Confirma con tu contraseña para firmar la declaración"),
      "incorrecta",
    );
    await usuario.click(within(modal).getByRole("button", { name: "Reconfirmar" }));
    expect(await within(modal).findByRole("alert")).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Reconfirmar servidor externo" }),
    ).toBeInTheDocument();
  });

  it("sin verificación en dos pasos la ventana lo exige y no enseña el formulario", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaServidor id="s-notas" />, crearFuenteDatosMock(0, { externoCambiado: true }));
    await usuario.click(
      await screen.findByRole("button", { name: "Ver qué cambió y reconfirmar" }),
    );
    const modal = await screen.findByRole("dialog", { name: "Reconfirmar servidor externo" });
    expect(await within(modal).findByText(/verificación en dos pasos/)).toBeVisible();
    expect(within(modal).queryByRole("checkbox")).toBeNull();
  });
});
