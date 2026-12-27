// Regression: a parent re-rendering (with a new function in `onCerrar`) must NOT return focus to the top
// of the window (on mobile it made the scroll jump when tapping a button at the bottom).
import { describe, expect, it } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Modal } from "@/componentes/ui/Modal";

function Prueba() {
  const [n, setN] = useState(0);
  return (
    <Modal abierto titulo="Ventana" onCerrar={() => setN(-1)} soloConBoton>
      <button>primero</button>
      <button onClick={() => setN(n + 1)}>abajo {n}</button>
    </Modal>
  );
}

/** Window that opens with content still loading (nothing focusable) and shows it later. */
function Cargando() {
  const [listo, setListo] = useState(false);
  return (
    <Modal abierto titulo="Cargando" onCerrar={() => undefined}>
      <button onClick={() => setListo(true)} hidden={listo}>
        cargar
      </button>
      {listo && (
        <>
          <button>uno</button>
          <button>dos</button>
        </>
      )}
    </Modal>
  );
}

describe("Modal", () => {
  it("con el foco en la propia ventana, Mayús+Tab no se sale al fondo: va al último y Tab al primero", async () => {
    const usuario = userEvent.setup();
    render(<Cargando />);
    // Focus is moved to the window (as if it had opened with nothing focusable) and the content appears.
    await usuario.click(screen.getByRole("button", { name: "cargar" }));
    screen.getByRole("dialog").focus();
    await usuario.tab({ shift: true });
    expect(screen.getByRole("button", { name: "dos" })).toHaveFocus();
    screen.getByRole("dialog").focus();
    await usuario.tab();
    expect(screen.getByRole("button", { name: "uno" })).toHaveFocus();
  });

  it("al volver a pintarse el padre, el foco se queda en el botón pulsado y no vuelve al primero", async () => {
    const usuario = userEvent.setup();
    render(<Prueba />);
    await usuario.click(screen.getByRole("button", { name: /^abajo/ }));
    await usuario.click(screen.getByRole("button", { name: /^abajo/ }));
    expect(screen.getByRole("button", { name: "abajo 2" })).toHaveFocus();
  });
});
