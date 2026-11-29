// Alerta que recomienda activar la verificación en dos pasos (doc 20 §3.5).
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AvisoDosFactores } from "@/componentes/estructura/AvisoDosFactores";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { CODIGO_2FA_DEMO } from "@/datos/mock/cuenta";

let ruta = "/inbox";
vi.mock("next/navigation", () => ({ usePathname: () => ruta }));

function renderizar(fuente = crearFuenteDatosMock(0)) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <AvisoDosFactores />
      </ProveedorDatos>
    </Proveedores>,
  );
}

describe("alerta de 2FA recomendado", () => {
  it("recomienda activarlo a quien no lo tiene y enlaza a Mi cuenta", async () => {
    ruta = "/inbox";
    renderizar();
    expect(await screen.findByText(/activa la verificación en dos pasos/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Activar ahora" })).toHaveAttribute(
      "href",
      "/settings/account",
    );
  });

  it("no aparece si ya lo tiene", async () => {
    ruta = "/inbox";
    const fuente = crearFuenteDatosMock(0);
    await fuente.cuenta.iniciarDosFactores("cualquiera");
    await fuente.cuenta.confirmarDosFactores(CODIGO_2FA_DEMO);
    const { container } = renderizar(fuente);
    // Se espera a que termine la comprobación antes de afirmar que no hay nada.
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector(".aviso-2fa")).toBeNull();
  });

  it("no aparece en la propia pantalla de Mi cuenta", async () => {
    ruta = "/settings/account";
    const { container } = renderizar();
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector(".aviso-2fa")).toBeNull();
  });
});
