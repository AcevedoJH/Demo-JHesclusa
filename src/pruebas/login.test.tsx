// Sign-in screen: email and password and, with 2FA enabled, the second step (code or recovery).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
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
  await usuario.type(screen.getByLabelText("Contraseña"), "Una-clave-larga-1");
  await usuario.click(screen.getByRole("button", { name: "Iniciar sesión" }));
}

beforeEach(() => {
  sessionStorage.clear();
  empujar.mockClear();
  window.history.replaceState(null, "", "/login");
});

describe("vuelta del proveedor (?social=)", () => {
  it("sin cuenta vinculada: explica cómo vincularla y limpia la dirección", async () => {
    window.history.replaceState(null, "", "/login?social=sin_cuenta");
    renderizar();
    expect(
      await screen.findByText(/no está vinculada a ninguna cuenta de JHesclusa/),
    ).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("administración o 2FA propio: dice que se entra con contraseña", async () => {
    window.history.replaceState(null, "", "/login?social=usa_contrasena");
    renderizar();
    expect(await screen.findByText(/entra con tu correo y contraseña/)).toBeInTheDocument();
  });

  it("un código desconocido se ignora (no se enseña nada)", async () => {
    window.history.replaceState(null, "", "/login?social=inventado");
    renderizar();
    await screen.findByLabelText("Correo electrónico");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("reanudar una petición OAuth (ChatGPT pide acceso y no había sesión)", () => {
  it("tras entrar vuelve a pedir acceso con los parámetros originales, no a la bandeja", async () => {
    const asignar = vi.fn();
    const q =
      "response_type=code&client_id=https%3A%2F%2Fchatgpt.com%2Fc.json&scope=mcp%3Aread&state=s&code_challenge=abc&code_challenge_method=S256&resource=http%3A%2F%2Fx%2Fmcp%2Fxx&sig=firma-caducada";
    window.history.replaceState(null, "", `/login?${q}`);
    // jsdom does not allow navigation: `location` is swapped ONLY during this test and restored afterwards.
    const original = Object.getOwnPropertyDescriptor(window, "location")!;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...window.location, search: `?${q}`, assign: asignar },
    });
    try {
      const usuario = userEvent.setup();
      renderizar();
      await enviarClave(usuario, "titular@ejemplo.com");
      await vi.waitFor(() => expect(asignar).toHaveBeenCalled());
    } finally {
      Object.defineProperty(window, "location", original);
    }
    const destino = new URL(asignar.mock.calls[0]![0] as string, "http://x");
    expect(destino.pathname).toBe("/api/auth/oauth2/authorize");
    expect(destino.searchParams.get("client_id")).toBe("https://chatgpt.com/c.json");
    expect(destino.searchParams.has("sig")).toBe(false);
    expect(empujar).not.toHaveBeenCalled();
  });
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

  it("con 2FA por correo: avisa de que se mandó el código, no ofrece códigos de recuperación y deja reenviar", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await enviarClave(usuario, "doble-correo@ejemplo.com");
    expect(
      await screen.findByText(/Te hemos enviado un código de 6 dígitos a tu correo/),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /código de recuperación/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Enviar otro código" })).toBeVisible();
    await usuario.type(screen.getByLabelText("Código de 6 dígitos"), "123456");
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

  describe("bloqueo por demasiados intentos: cuenta atrás", () => {
    function fuenteBloqueada(segundos: number, intentos?: number) {
      const fuente = crearFuenteDatosMock(0);
      fuente.acceso.iniciarSesion = async () => {
        throw new ErrorFuente("demasiadas_peticiones", {
          esperarSegundos: segundos,
          ...(intentos ? { intentosFallidos: intentos } : {}),
        });
      };
      return fuente;
    }

    it("dice cuántos intentos fallidos hubo y muestra la cuenta atrás; el botón queda desactivado", async () => {
      const usuario = userEvent.setup();
      renderizar(fuenteBloqueada(300, 10));
      await enviarClave(usuario, "titular@ejemplo.com");
      const aviso = await screen.findByTestId("aviso-espera");
      expect(aviso).toHaveTextContent(
        "Ha habido 10 intentos fallidos. Puedes volver a intentarlo dentro de 5:00",
      );
      expect(aviso).not.toHaveTextContent("soporte");
      expect(screen.getByTestId("cuenta-atras")).toHaveTextContent("5:00");
      expect(screen.getByRole("button", { name: "Iniciar sesión" })).toBeDisabled();
    });

    it("sin el dato de intentos, usa el texto general con la cuenta atrás", async () => {
      const usuario = userEvent.setup();
      renderizar(fuenteBloqueada(60));
      await enviarClave(usuario, "titular@ejemplo.com");
      expect(await screen.findByTestId("aviso-espera")).toHaveTextContent(
        "Demasiados intentos. Puedes volver a intentarlo dentro de 1:00",
      );
    });

    it("la cuenta atrás avanza y, al llegar a 0, desaparece y el botón vuelve a funcionar", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        renderizar(fuenteBloqueada(3, 5));
        await enviarClave(usuario, "titular@ejemplo.com");
        expect(await screen.findByTestId("cuenta-atras")).toHaveTextContent("0:03");
        act(() => {
          vi.advanceTimersByTime(2000);
        });
        expect(screen.getByTestId("cuenta-atras")).toHaveTextContent("0:01");
        act(() => {
          vi.advanceTimersByTime(1500);
        });
        await waitFor(() => expect(screen.queryByTestId("aviso-espera")).toBeNull());
        expect(screen.getByRole("button", { name: "Iniciar sesión" })).toBeEnabled();
      } finally {
        vi.useRealTimers();
      }
    });

    it("al recargar la página sigue ahí (con el mismo correo); con OTRO correo no sale; al volver al primero, sí", async () => {
      const usuario = userEvent.setup();
      const { unmount } = renderizar(fuenteBloqueada(300, 5));
      await enviarClave(usuario, "Titular@ejemplo.com");
      await screen.findByTestId("aviso-espera");
      unmount(); // "reload": the screen is destroyed but what is stored in the tab remains
      renderizar(fuenteBloqueada(300, 5));
      expect(await screen.findByTestId("aviso-espera")).toHaveTextContent("5 intentos fallidos");
      expect(screen.getByLabelText("Correo electrónico")).toHaveValue("titular@ejemplo.com");
      // Another account: no countdown and the button enabled.
      const campo = screen.getByLabelText("Correo electrónico");
      await usuario.clear(campo);
      await usuario.type(campo, "otra@ejemplo.com");
      expect(screen.queryByTestId("aviso-espera")).toBeNull();
      expect(screen.getByRole("button", { name: "Iniciar sesión" })).toBeEnabled();
      // Back to the first: the countdown continues.
      await usuario.clear(campo);
      await usuario.type(campo, "TITULAR@ejemplo.com");
      expect(screen.getByTestId("aviso-espera")).toBeInTheDocument();
    });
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
