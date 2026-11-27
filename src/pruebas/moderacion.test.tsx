// Pruebas de la pantalla «Moderación» (con la fuente de datos de ejemplo, sin pausas).
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Moderacion } from "@/componentes/administracion/Moderacion";
import {
  ProveedorModeracion,
  useModeracion,
} from "@/componentes/administracion/ProveedorModeracion";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

/** Muestra el contador de casos abiertos (el que lleva el menú lateral). */
function Contador() {
  const { abiertos } = useModeracion();
  return <output aria-label="abiertos">{abiertos}</output>;
}

function renderizar() {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <ProveedorModeracion activo>
          <Contador />
          <Moderacion />
        </ProveedorModeracion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

const filas = () => screen.getAllByRole("row").slice(1);

beforeEach(() => localStorage.clear());

describe("Moderación", () => {
  it("lista los casos, el más urgente primero, con su gravedad, plazo y estado", async () => {
    renderizar();
    await screen.findByText("marta@ejemplo.com");
    expect(filas()).toHaveLength(3);
    // Orden por plazo: marta (24 h), luis (46 h), ana (3 días).
    expect(filas().map((f) => within(f).getAllByRole("cell")[0]?.textContent)).toEqual([
      "marta@ejemplo.com",
      "luis@ejemplo.com",
      "ana@ejemplo.com",
    ]);
    const marta = within(filas()[0]!);
    expect(marta.getByText("Crítico")).toBeInTheDocument();
    expect(marta.getByText("Con declaración del usuario")).toBeInTheDocument();
    expect(marta.getByText(/^\d+ h$/)).toBeInTheDocument();
    expect(within(filas()[2]!).getByText("3 d")).toBeInTheDocument();
    expect(screen.getByLabelText("abiertos")).toHaveTextContent("3");
  });

  it("revisar muestra el caso: extracto mínimo, regla, avisos y la declaración del usuario", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Revisar: marta@ejemplo.com" }));
    const modal = await screen.findByRole("dialog", { name: "Revisar caso" });
    expect(modal).toHaveTextContent("Avisos actuales: 1/3");
    expect(modal).toHaveTextContent("PHISH-URL v1.0");
    expect(modal).toHaveTextContent("banc0-seguro.example");
    expect(modal).toHaveTextContent("Fue un enlace que me pasaron");
  });

  it("sin motivación no se decide nada", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Revisar: ana@ejemplo.com" }));
    const modal = await screen.findByRole("dialog", { name: "Revisar caso" });
    expect(
      within(modal).getByText("(el usuario aún no ha enviado su declaración)"),
    ).toBeInTheDocument();
    await usuario.click(within(modal).getByRole("button", { name: "Bloquear cuenta" }));
    expect(await within(modal).findByRole("alert")).toHaveTextContent(
      "La motivación es obligatoria",
    );
    expect(screen.getByLabelText("abiertos")).toHaveTextContent("3");
  });

  it("reactivar con aviso: avisa «aviso 1 de 3», cierra la ventana y baja el contador", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Revisar: ana@ejemplo.com" }));
    const modal = await screen.findByRole("dialog", { name: "Revisar caso" });
    await usuario.type(
      within(modal).getByLabelText(/Motivación de la decisión/),
      "Incumplimiento real",
    );
    await usuario.click(within(modal).getByRole("button", { name: "Reactivar con aviso" }));
    expect(await screen.findByText("Cuenta reactivada con aviso 1 de 3")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("abiertos")).toHaveTextContent("2");
    // Resuelto: sin botón de revisar y al final de la lista.
    expect(
      screen.queryByRole("button", { name: "Revisar: ana@ejemplo.com" }),
    ).not.toBeInTheDocument();
    expect(within(filas()[2]!).getByText("Resuelto")).toBeInTheDocument();
  });

  it("falso positivo y bloqueo tienen su propio aviso", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Revisar: ana@ejemplo.com" }));
    let modal = await screen.findByRole("dialog", { name: "Revisar caso" });
    await usuario.type(within(modal).getByLabelText(/Motivación/), "Era un ejemplo");
    await usuario.click(
      within(modal).getByRole("button", { name: "Falso positivo: reactivar sin aviso" }),
    );
    expect(
      await screen.findByText(/Cuenta reactivada sin aviso; la regla se revisará/),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Revisar: marta@ejemplo.com" }));
    modal = await screen.findByRole("dialog", { name: "Revisar caso" });
    await usuario.type(within(modal).getByLabelText(/Motivación/), "Phishing evidente");
    await usuario.click(within(modal).getByRole("button", { name: "Bloquear cuenta" }));
    expect(await screen.findByText("Cuenta bloqueada tras revisión humana")).toBeInTheDocument();
  });

  it("con 2 avisos, «Reactivar con aviso» no está disponible (el tercero bloquea) y se explica", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Revisar: luis@ejemplo.com" }));
    const modal = await screen.findByRole("dialog", { name: "Revisar caso" });
    expect(within(modal).getByText(/Es el tercer aviso/)).toBeInTheDocument();
    expect(within(modal).getByRole("button", { name: "Reactivar con aviso" })).toBeDisabled();
    expect(within(modal).getByRole("button", { name: "Bloquear cuenta" })).toBeEnabled();
  });
});
