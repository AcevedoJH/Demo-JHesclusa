// Avisos emergentes («toast»): salen, se quitan solos y NO dejan temporizadores vivos al desmontar
// (un temporizador suelto saltaba con el navegador simulado ya cerrado: «window is not defined» en CI).
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { ProveedorAvisos, useAviso } from "@/componentes/ui/Avisos";

function Disparador() {
  const avisar = useAviso();
  return <button onClick={() => avisar("Guardado")}>Avisar</button>;
}

afterEach(() => vi.useRealTimers());

describe("avisos emergentes", () => {
  it("el aviso aparece y se quita solo pasado su tiempo", () => {
    vi.useFakeTimers();
    render(
      <ProveedorAvisos>
        <Disparador />
      </ProveedorAvisos>,
    );
    act(() => screen.getByRole("button", { name: "Avisar" }).click());
    expect(screen.getByRole("status")).toHaveTextContent("Guardado");
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByRole("status")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("al desmontar se cancelan los temporizadores pendientes", () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <ProveedorAvisos>
        <Disparador />
      </ProveedorAvisos>,
    );
    act(() => screen.getByRole("button", { name: "Avisar" }).click());
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
