// Pruebas de las pantallas de registro y cuenta suspendida (con la fuente de datos de ejemplo).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { Registro } from "@/componentes/pantallas/Registro";
import { CuentaSuspendida } from "@/componentes/pantallas/CuentaSuspendida";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteAccesoMock } from "@/datos/mock";
import { INVITACION_DEMO } from "@/datos/mock/datosDemo";

// --- Simulación de la navegación de Next.js (en las pruebas no hay enrutador real) ---
const empujar = vi.fn();
let parametros = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: empujar, back: vi.fn() }),
  useSearchParams: () => parametros,
}));

/** Envuelve la pantalla con los proveedores y una fuente de datos de ejemplo sin pausas. */
function renderizar(pantalla: ReactNode, fuente?: FuenteDatos) {
  const f = fuente ?? { acceso: crearFuenteAccesoMock(0) };
  return render(
    <Proveedores>
      <ProveedorDatos fuente={f}>{pantalla}</ProveedorDatos>
    </Proveedores>,
  );
}

/** Rellena el formulario de registro con datos válidos (cambiando lo que se indique). */
async function rellenarRegistro(
  usuario: ReturnType<typeof userEvent.setup>,
  extra: { codigo?: string; nacimiento?: string } = {},
) {
  await usuario.type(
    screen.getByLabelText("Código de invitación"),
    extra.codigo ?? INVITACION_DEMO.codigo,
  );
  await usuario.type(screen.getByLabelText("Contraseña"), "una-clave-muy-larga");
  await usuario.type(screen.getByLabelText("Repite la contraseña"), "una-clave-muy-larga");
  await usuario.type(
    screen.getByLabelText("Fecha de nacimiento"),
    extra.nacimiento ?? "1990-01-01",
  );
  await usuario.click(screen.getByLabelText(/Declaro que tengo 18 años/));
  await usuario.click(screen.getByLabelText(/He leído y acepto/));
}

beforeEach(() => {
  empujar.mockClear();
  parametros = new URLSearchParams();
});

describe("Registro", () => {
  it("con el enlace de invitación, el correo queda fijado y no editable", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    renderizar(<Registro />);
    const correo = screen.getByLabelText("Correo electrónico");
    await waitFor(() => expect(correo).toHaveValue(INVITACION_DEMO.correo));
    expect(correo).toHaveAttribute("readonly");
  });

  it("sin enlace, explica que hace falta y no permite registrarse", async () => {
    const usuario = userEvent.setup();
    renderizar(<Registro />);
    expect(screen.getByText(/necesitas el enlace de invitación/i)).toBeInTheDocument();
    await usuario.type(screen.getByLabelText("Correo electrónico"), INVITACION_DEMO.correo);
    await rellenarRegistro(usuario);
    await usuario.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invitación o código no válidos");
    expect(empujar).not.toHaveBeenCalled();
  });

  it("un código incorrecto da el mensaje neutro y los intentos restantes", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    const usuario = userEvent.setup();
    renderizar(<Registro />);
    await waitFor(() =>
      expect(screen.getByLabelText("Correo electrónico")).toHaveValue(INVITACION_DEMO.correo),
    );
    await rellenarRegistro(usuario, { codigo: "JAH-MALO" });
    await usuario.click(screen.getByRole("button", { name: "Crear cuenta" }));
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("Invitación o código no válidos");
    expect(alerta).toHaveTextContent("Intentos restantes: 4");
  });

  it("un menor de 18 años es rechazado sin llegar al servidor", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    const usuario = userEvent.setup();
    const fuente = { acceso: crearFuenteAccesoMock(0) };
    const espia = vi.spyOn(fuente.acceso, "registrar");
    renderizar(<Registro />, fuente);
    await waitFor(() =>
      expect(screen.getByLabelText("Correo electrónico")).toHaveValue(INVITACION_DEMO.correo),
    );
    const hoy = new Date();
    await rellenarRegistro(usuario, { nacimiento: `${hoy.getFullYear() - 10}-01-01` });
    await usuario.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("solo para mayores de 18 años");
    expect(espia).not.toHaveBeenCalled();
  });

  it("las casillas no vienen premarcadas y son obligatorias", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    const usuario = userEvent.setup();
    renderizar(<Registro />);
    expect(screen.getByLabelText(/Declaro que tengo 18 años/)).not.toBeChecked();
    expect(screen.getByLabelText(/He leído y acepto/)).not.toBeChecked();
    await waitFor(() =>
      expect(screen.getByLabelText("Correo electrónico")).toHaveValue(INVITACION_DEMO.correo),
    );
    await usuario.type(screen.getByLabelText("Código de invitación"), INVITACION_DEMO.codigo);
    await usuario.type(screen.getByLabelText("Contraseña"), "una-clave-muy-larga");
    await usuario.type(screen.getByLabelText("Repite la contraseña"), "una-clave-muy-larga");
    await usuario.type(screen.getByLabelText("Fecha de nacimiento"), "1990-01-01");
    await usuario.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Debes marcar la declaración");
  });

  it("con todo correcto crea la cuenta y vuelve al acceso", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    const usuario = userEvent.setup();
    renderizar(<Registro />);
    await waitFor(() =>
      expect(screen.getByLabelText("Correo electrónico")).toHaveValue(INVITACION_DEMO.correo),
    );
    await rellenarRegistro(usuario);
    await usuario.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await waitFor(() => expect(empujar).toHaveBeenCalledWith("/login"));
  });
});

describe("CuentaSuspendida", () => {
  it("el aviso 1 habla de suspensión TEMPORAL, no de bloqueo", async () => {
    parametros = new URLSearchParams({ aviso: "1" });
    renderizar(<CuentaSuspendida />);
    expect(
      await screen.findByRole("heading", { name: "Cuenta suspendida temporalmente" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Cuenta bloqueada")).not.toBeInTheDocument();
  });

  it("el aviso 3 indica el bloqueo tras revisión humana", async () => {
    parametros = new URLSearchParams({ aviso: "3" });
    renderizar(<CuentaSuspendida />);
    expect(await screen.findByRole("heading", { name: "Cuenta bloqueada" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Aviso 3 de 3/ })).toBeInTheDocument();
  });

  it("exige escribir la declaración antes de enviarla y luego confirma", async () => {
    parametros = new URLSearchParams({ aviso: "2" });
    const usuario = userEvent.setup();
    renderizar(<CuentaSuspendida />);
    await screen.findByRole("heading", { name: "Cuenta suspendida temporalmente" });
    await usuario.click(screen.getByRole("button", { name: "Enviar a revisión humana" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Escribe tu declaración");
    await usuario.type(screen.getByLabelText("Tu declaración"), "Fue un error mío.");
    await usuario.type(screen.getByLabelText("Correo de contacto"), "ana@ejemplo.com");
    await usuario.click(screen.getByRole("button", { name: "Enviar a revisión humana" }));
    expect(await screen.findByText(/Hemos recibido tu declaración/)).toBeInTheDocument();
  });
});
