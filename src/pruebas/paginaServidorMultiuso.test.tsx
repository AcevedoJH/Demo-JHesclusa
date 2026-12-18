// Page of a MULTIPURPOSE server: a newly created, empty one can be configured or cancelled without leaving an
// orphan server, and from the summary and "Settings" one reaches "Modules" (where tokens are changed).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaginaServidor } from "@/componentes/servidores/PaginaServidor";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

const { push, parametros } = vi.hoisted(() => ({
  push: vi.fn(),
  parametros: { valor: "" },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/servers/s-multiuso",
  useSearchParams: () => new URLSearchParams(parametros.valor),
}));

function renderizar() {
  const fuente = crearFuenteDatosMock(0, { multiuso: true });
  render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <PaginaServidor id="s-multiuso" />
      </ProveedorDatos>
    </Proveedores>,
  );
  return fuente;
}

beforeEach(() => {
  localStorage.clear();
  push.mockClear();
  parametros.valor = "";
});

describe("servidor multiuso: configurar y editar", () => {
  it("un servidor sin ninguna función activada lo avisa y ofrece «Configurar», que lleva a «Módulos»", async () => {
    const u = userEvent.setup();
    renderizar();
    const panel = await screen.findByRole("tabpanel");
    expect(
      within(panel).getByText(/todavía no tiene ninguna función activada/),
    ).toBeInTheDocument();
    await u.click(within(panel).getByRole("button", { name: "Configurar" }));
    expect(await screen.findByLabelText("Activar más módulos:")).toBeInTheDocument();
  });

  it("«Ajustes» explica dónde se cambian los tokens y lleva a «Módulos»", async () => {
    const u = userEvent.setup();
    renderizar();
    await screen.findByRole("tabpanel");
    await u.click(screen.getByRole("tab", { name: "Ajustes" }));
    const panel = await screen.findByRole("tabpanel");
    expect(within(panel).getByText(/se cambian en la pestaña «Módulos»/)).toBeInTheDocument();
    await u.click(within(panel).getByRole("button", { name: "Configurar" }));
    expect(await screen.findByLabelText("Activar más módulos:")).toBeInTheDocument();
  });

  it("recién creado (?modulo=…) y vacío: «Cancelar» ofrece eliminarlo; si no, no se borra nada", async () => {
    const u = userEvent.setup();
    parametros.valor = "modulo=notify";
    const fuente = renderizar();
    const f = await screen.findByRole("form", { name: "Avisos al móvil" });
    await u.click(within(f).getByRole("button", { name: "Cancelar" }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText(/se eliminará/)).toBeInTheDocument();
    // Cancel in the window: it stays and is not deleted.
    await u.click(within(dialogo).getByRole("button", { name: "Cancelar" }));
    expect((await fuente.servidores.listar()).some((s) => s.id === "s-multiuso")).toBe(true);
    // Confirm: it is removed and the list is shown again.
    await u.click(within(f).getByRole("button", { name: "Cancelar" }));
    await u.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Eliminar el servidor",
      }),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith("/servers"));
    expect((await fuente.servidores.listar()).some((s) => s.id === "s-multiuso")).toBe(false);
  });
});
