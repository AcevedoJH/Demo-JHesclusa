// Secret field tests: always hidden, visible only for a few seconds and hidden again.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CampoSecreto, SEGUNDOS_VISIBLE } from "@/componentes/ui/CampoSecreto";
import { Proveedores } from "@/componentes/estructura/Proveedores";

function renderizar() {
  return render(
    <Proveedores>
      <CampoSecreto etiqueta="Token de prueba" />
      <button>Otro</button>
    </Proveedores>,
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => vi.useRealTimers());

describe("CampoSecreto", () => {
  it("empieza oculto (type=password), sin autocompletar", () => {
    renderizar();
    const campo = screen.getByLabelText("Token de prueba");
    expect(campo).toHaveAttribute("type", "password");
    expect(campo).toHaveAttribute("autocomplete", "off");
  });

  it("«Ver» lo muestra y a los pocos segundos se oculta solo", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderizar();
    await usuario.type(screen.getByLabelText("Token de prueba"), "abc123");
    await usuario.click(screen.getByRole("button", { name: `Ver ${SEGUNDOS_VISIBLE} s` }));
    expect(screen.getByLabelText("Token de prueba")).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Ocultar" })).toHaveAttribute("aria-pressed", "true");
    act(() => {
      vi.advanceTimersByTime(SEGUNDOS_VISIBLE * 1000 + 50);
    });
    expect(screen.getByLabelText("Token de prueba")).toHaveAttribute("type", "password");
    // What was typed is still there, it was only hidden.
    expect(screen.getByLabelText("Token de prueba")).toHaveValue("abc123");
  });

  it("«Ocultar» lo oculta al momento y al salir del campo también", async () => {
    const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderizar();
    await usuario.click(screen.getByRole("button", { name: `Ver ${SEGUNDOS_VISIBLE} s` }));
    await usuario.click(screen.getByRole("button", { name: "Ocultar" }));
    expect(screen.getByLabelText("Token de prueba")).toHaveAttribute("type", "password");
    // Show it again and leave the field towards another element.
    await usuario.click(screen.getByRole("button", { name: `Ver ${SEGUNDOS_VISIBLE} s` }));
    await usuario.click(screen.getByLabelText("Token de prueba"));
    await usuario.click(screen.getByRole("button", { name: "Otro" }));
    expect(screen.getByLabelText("Token de prueba")).toHaveAttribute("type", "password");
  });
});
