// Control del titular sobre los servidores externos (BE-6, paso 6.8): lista de todos, desactivar, bloquear dominios.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaginaServidor } from "@/componentes/servidores/PaginaServidor";
import { Servidores } from "@/componentes/servidores/Servidores";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { ErrorFuente } from "@/datos/errores";
import { ProveedorSesion } from "@/datos/sesion";
import { crearFuenteDatosMock } from "@/datos/mock";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/servers",
  useSearchParams: () => new URLSearchParams(),
}));

const TITULAR = { correo: "titular@ejemplo.com", nombre: "Titular", rol: "owner", permisos: [] };
const USUARIO = { correo: "usuario@ejemplo.com", nombre: "Usuario", rol: "user", permisos: [] };

function renderizar(pantalla: React.ReactNode, persona = TITULAR, fuente?: FuenteDatos) {
  sessionStorage.setItem("jah-sesion-demo", JSON.stringify(persona));
  // La fuente de acceso lee la sesión al crearse: tiene que crearse DESPUÉS de dejarla guardada.
  const datos = fuente ?? crearFuenteDatosMock(0);
  return render(
    <Proveedores>
      <ProveedorDatos fuente={datos}>
        <ProveedorSesion>{pantalla}</ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("fuente de ejemplo", () => {
  it("bloquear un dominio marca los servidores que cuelgan de él y desbloquear lo deshace", async () => {
    const f = crearFuenteDatosMock(0).servidores;
    await f.bloquearHost("Ejemplo.ORG", "prueba");
    expect((await f.listar()).find((s) => s.id === "s-ejemplo")?.hostBloqueado).toBe(true);
    expect(
      (await f.listarExternosDePlataforma()).find((x) => x.id === "s-ejemplo")?.hostBloqueado,
    ).toBe(true);
    await f.desbloquearHost("ejemplo.org");
    expect((await f.listar()).find((s) => s.id === "s-ejemplo")?.hostBloqueado).toBe(false);
  });

  it("valida el dominio, rechaza repetidos y desactivar un id inexistente da no_existe", async () => {
    const f = crearFuenteDatosMock(0).servidores;
    await expect(f.bloquearHost("10.0.0.1")).rejects.toMatchObject({ codigo: "validacion" });
    await f.bloquearHost("malo.com");
    await expect(f.bloquearHost("malo.com")).rejects.toMatchObject({ codigo: "estado" });
    await expect(f.desbloquearHost("nada.com")).rejects.toBeInstanceOf(ErrorFuente);
    await expect(f.desactivarExterno("nada", true)).rejects.toMatchObject({ codigo: "no_existe" });
  });
});

describe("pantalla Servidores", () => {
  it("quien no es titular NO ve el control", async () => {
    renderizar(<Servidores />, USUARIO);
    await screen.findAllByRole("row");
    expect(screen.queryByRole("heading", { name: "Control de servidores externos" })).toBeNull();
  });

  it("el titular ve los externos de todas las personas y puede desactivar uno con confirmación", async () => {
    const usuario = userEvent.setup();
    renderizar(<Servidores />);
    const region = await screen.findByRole("region", {
      name: "Servidores externos de todas las personas",
    });
    expect(within(region).getByText("marta@ejemplo.com")).toBeInTheDocument();
    await usuario.click(within(region).getByRole("button", { name: "Desactivar: Notas de Marta" }));
    const modal = await screen.findByRole("dialog", {
      name: "Desactivar este servidor para todos",
    });
    expect(within(modal).queryByRole("checkbox")).toBeNull(); // nunca «No volver a mostrar»
    await usuario.click(within(modal).getByRole("button", { name: "Desactivar" }));
    expect(await within(region).findByText("Desactivado por el titular")).toBeInTheDocument();
    await usuario.click(within(region).getByRole("button", { name: "Reactivar: Notas de Marta" }));
    expect(
      await within(region).findByRole("button", { name: "Desactivar: Notas de Marta" }),
    ).toBeInTheDocument();
  });

  it("bloquear un dominio: valida, lo añade a la lista y se puede desbloquear", async () => {
    const usuario = userEvent.setup();
    renderizar(<Servidores />);
    const campo = await screen.findByLabelText("Dominio a bloquear");
    await usuario.type(campo, "https://malo.com");
    await usuario.click(screen.getByRole("button", { name: "Bloquear dominio" }));
    expect(await screen.findByText(/Escribe solo un nombre de dominio/)).toBeInTheDocument();
    await usuario.clear(campo);
    await usuario.type(campo, "malo.com");
    await usuario.click(screen.getByRole("button", { name: "Bloquear dominio" }));
    const tabla = await screen.findByRole("region", { name: "Dominios bloqueados" });
    expect(within(tabla).getByText("malo.com")).toBeInTheDocument();
    await usuario.click(within(tabla).getByRole("button", { name: "Desbloquear: malo.com" }));
    const modal = await screen.findByRole("dialog", { name: "Desbloquear el dominio" });
    await usuario.click(within(modal).getByRole("button", { name: "Desbloquear" }));
    expect(await screen.findByText("No hay ningún dominio bloqueado.")).toBeInTheDocument();
  });

  it("la lista marca un servidor desactivado y la página del servidor lo explica", async () => {
    const fuente = crearFuenteDatosMock(0);
    await fuente.servidores.desactivarExterno("s-ejemplo", true);
    renderizar(<PaginaServidor id="s-ejemplo" />, TITULAR, fuente);
    expect(await screen.findByText(/ha desactivado este servidor para todos/)).toBeInTheDocument();
  });
});
