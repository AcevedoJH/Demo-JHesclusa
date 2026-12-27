// Guided tour and "Start here" guide: starts only on request, advances with "Got it" and can be skipped.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { EmpezarAqui } from "@/componentes/panel/EmpezarAqui";
import { RecorridoGuiado } from "@/componentes/panel/RecorridoGuiado";
import { es } from "@/i18n/es";
import { fijarPasoRecorrido, pasoActual, PASOS_RECORRIDO } from "@/lib/recorrido";

const empujar = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: empujar }),
  usePathname: () => "/inbox",
}));

const dibujar = () =>
  render(
    <Proveedores>
      <EmpezarAqui />
      <RecorridoGuiado />
    </Proveedores>,
  );

beforeEach(() => {
  sessionStorage.clear();
  empujar.mockClear();
});

describe("guía «Empieza aquí» y recorrido guiado", () => {
  it("dice que no hay datos, lista los pasos con enlaces y no arranca el recorrido solo", () => {
    dibujar();
    expect(screen.getByText(es.empTitulo)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: es.nav_catalog })).toHaveAttribute("href", "/catalog");
    expect(screen.getByRole("link", { name: es.nav_servers })).toHaveAttribute("href", "/servers");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(pasoActual()).toBeNull();
  });

  it("«Recorrido guiado» lo abre; «Entendido» avanza y lleva a la pantalla; el último paso termina", async () => {
    const usuario = userEvent.setup();
    dibujar();
    await usuario.click(screen.getByRole("button", { name: es.tourStart }));
    expect(screen.getByRole("dialog")).toHaveTextContent(es.tour1T);
    await usuario.click(screen.getByRole("button", { name: es.tourNext }));
    expect(empujar).toHaveBeenLastCalledWith("/catalog");
    expect(screen.getByRole("dialog")).toHaveTextContent(es.tour2T);
    for (let i = 2; i < PASOS_RECORRIDO.length; i++) {
      await usuario.click(screen.getByRole("button", { name: es.tourNext }));
    }
    expect(screen.getByRole("dialog")).toHaveTextContent(es.tour5T);
    await usuario.click(screen.getByRole("button", { name: es.tourDone }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("«Saltar» y Escape cierran el recorrido", async () => {
    const usuario = userEvent.setup();
    dibujar();
    await usuario.click(screen.getByRole("button", { name: es.tourStart }));
    await usuario.click(screen.getByRole("button", { name: es.tourSkip }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    act(() => fijarPasoRecorrido(1));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
