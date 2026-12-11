// Pantalla de acceso: correo y contraseña y, con 2FA activado, el segundo paso (código o recuperación).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PaginaLogin from "@/app/(publico)/login/page";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ErrorFuente } from "@/datos/errores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { ProveedorSesion } from "@/datos/sesion";

const empujar = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: empujar, replace: vi.fn(), back: vi.fn() }),
}));

function renderizar(fuente: FuenteDatos = crearFuenteDatosMock(0)) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorSesion>
          <PaginaLogin />
        </ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

async function enviarClave(usuario: ReturnType<typeof userEvent.setup>, correo: string) {
  await usuario.type(await screen.findByLabelText("Correo electrónico"), correo);
  await usuario.type(screen.getByLabelText("Contraseña"), "una-clave-larga-1");
  await usuario.click(screen.getByRole("button", { name: "Iniciar sesión" }));
}

beforeEach(() => {
  sessionStorage.clear();
  empujar.mockClear();
});

describe("acceso", () => {
  it("sin 2FA: correo y contraseña abren la bandeja directamente", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await enviarClave(usuario, "titular@ejemplo.com");
    await vi.waitFor(() => expect(empujar).toHaveBeenCalledWith("/inbox"));
    expect(screen.queryByText("Verificación en dos pasos")).toBeNull();
  });

  it("con 2FA: la contraseña sola NO entra; pide el código; uno malo avisa y el bueno abre la bandeja", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await enviarClave(usuario, "doble@ejemplo.com");
    expect(await screen.findByRole("heading", { name: "Verificación en dos pasos" })).toBeVisible();
    expect(empujar).not.toHaveBeenCalled();
    const campo = screen.getByLabelText("Código de 6 dígitos");
    await usuario.type(campo, "000000");
    await usuario.click(screen.getByRole("button", { name: "Verificar y entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("El código no es correcto");
    expect(empujar).not.toHaveBeenCalled();
    await usuario.clear(campo);
    await usuario.type(campo, "123456");
    await usuario.click(screen.getByRole("button", { name: "Verificar y entrar" }));
    await vi.waitFor(() => expect(empujar).toHaveBeenCalledWith("/inbox"));
  });

  it("el botón de verificar no se activa hasta tener 6 dígitos y solo admite números", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await enviarClave(usuario, "doble@ejemplo.com");
    const campo = await screen.findByLabelText("Código de 6 dígitos");
    await usuario.type(campo, "12ab34");
    expect(campo).toHaveValue("1234");
    expect(screen.getByRole("button", { name: "Verificar y entrar" })).toBeDisabled();
  });

  it("se puede entrar con un código de recuperación y volver al primer paso", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await enviarClave(usuario, "doble@ejemplo.com");
    await usuario.click(
      await screen.findByRole("button", { name: "Usar un código de recuperación" }),
    );
    await usuario.type(screen.getByLabelText("Código de recuperación"), "RECUP-DEMO");
    await usuario.click(screen.getByRole("button", { name: "Verificar y entrar" }));
    await vi.waitFor(() => expect(empujar).toHaveBeenCalledWith("/inbox"));
  });

  it("«Volver» regresa a correo y contraseña", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await enviarClave(usuario, "doble@ejemplo.com");
    await usuario.click(await screen.findByRole("button", { name: "Volver" }));
    expect(await screen.findByLabelText("Correo electrónico")).toBeVisible();
  });

  it("si el servidor limita los intentos, lo dice con claridad (no «contraseña incorrecta»)", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    fuente.acceso.iniciarSesion = async () => {
      throw new ErrorFuente("demasiadas_peticiones");
    };
    renderizar(fuente);
    await enviarClave(usuario, "titular@ejemplo.com");
    expect(await screen.findByRole("alert")).toHaveTextContent("Demasiados intentos");
  });

  it("con «demasiados intentos» dice CUÁNTO hay que esperar (redondeado hacia arriba) y que no hace falta escribir a soporte", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    fuente.acceso.iniciarSesion = async () => {
      throw new ErrorFuente("demasiadas_peticiones", { esperarSegundos: 241 });
    };
    renderizar(fuente);
    await enviarClave(usuario, "titular@ejemplo.com");
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("debes esperar 5 minutos");
    expect(alerta).toHaveTextContent("no hace falta escribir a soporte");
  });

  it("credenciales no válidas: mensaje neutro", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.type(await screen.findByLabelText("Correo electrónico"), "no-es-correo");
    await usuario.type(screen.getByLabelText("Contraseña"), "x");
    await usuario.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Correo o contraseña incorrectos");
  });
});
