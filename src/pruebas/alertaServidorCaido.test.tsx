// Columna «Alerta» y botón «¿Qué hacer?» de un servidor caído: abre el buzón de avisos.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { Servidores } from "@/componentes/servidores/Servidores";
import { ABRIR_AVISOS } from "@/componentes/servidores/AlertaServidorCaido";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/servers",
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem(
    "jah-sesion-demo",
    JSON.stringify({ correo: "titular@ejemplo.com", rol: "owner" }),
  );
});

describe("Alerta de servidor caído", () => {
  it("aparece la columna Alerta solo en la fila del servidor caído y abre el buzón", async () => {
    const alAbrir = vi.fn();
    window.addEventListener(ABRIR_AVISOS, alAbrir);
    render(
      <Proveedores>
        <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
          <Servidores />
        </ProveedorDatos>
      </Proveedores>,
    );
    expect(await screen.findByRole("columnheader", { name: "Alerta" })).toBeInTheDocument();
    const botones = screen.getAllByTestId("alerta-servidor-caido");
    expect(botones).toHaveLength(1);
    expect(screen.queryByTestId("aviso-servidor-caido")).toBeNull();
    await userEvent.click(botones[0]);
    expect(alAbrir).toHaveBeenCalledTimes(1);
    window.removeEventListener(ABRIR_AVISOS, alAbrir);
  });
});
