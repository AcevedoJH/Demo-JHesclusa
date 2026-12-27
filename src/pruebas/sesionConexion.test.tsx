// Connection session: creates the token, shows it ONCE with the command filled in, watches the connection and forces finishing.
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ConectarAgente } from "@/componentes/servidores/ConectarAgente";
import { SesionConexion } from "@/componentes/servidores/SesionConexion";
import { crearFuenteDatosMock } from "@/datos/mock";
import type { FuenteDatos } from "@/datos/fuente";
import { es } from "@/i18n/es";
import { elegirOpcion } from "./ayudasSelector";
import { TITULAR_PRUEBA } from "./usuariosPrueba";

function pintar(ui: React.ReactNode, fuente: FuenteDatos = crearFuenteDatosMock(0)) {
  return render(
    <Proveedores fuente={fuente} usuarioInicial={TITULAR_PRUEBA}>
      {ui}
    </Proveedores>,
  );
}
const servidor = async (fuente: FuenteDatos) => (await fuente.servidores.listar())[0]!;

describe("sesión de conexión", () => {
  it("desde «Conecta a tu agente»: el botón abre la ventana con el token y el comando ya relleno", async () => {
    const usuario = userEvent.setup();
    pintar(<ConectarAgente />);
    await elegirOpcion(usuario, es.caStepAgent, "Claude Code");
    // Before creating, the command has the marker.
    expect(await screen.findByText(/Bearer <TOKEN>/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: es.caCreate }));
    const token = (await screen.findByTestId("sesion-token")).textContent ?? "";
    expect(token.length).toBeGreaterThan(10);
    const ventana = screen.getByTestId("sesion-conexion");
    // The command in the window has the real token, not the marker.
    expect(within(ventana).getByText(/claude mcp add/).textContent).toContain(`Bearer ${token}`);
    expect(within(ventana).getByTestId("sesion-estado")).toHaveTextContent("Falta un último paso");
  });

  it("Escape no cierra la ventana; «Finalizar» antes de conectar pide confirmación y borra el token", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    const alFinalizar = vi.fn();
    pintar(
      <SesionConexion
        agente="codex"
        nombreAgente="Codex (OpenAI)"
        servidor={await servidor(fuente)}
        onFinalizar={alFinalizar}
      />,
      fuente,
    );
    await screen.findByTestId("sesion-token");
    await usuario.keyboard("{Escape}");
    expect(screen.getByTestId("sesion-token")).toBeInTheDocument();
    expect(alFinalizar).not.toHaveBeenCalled();
    await usuario.click(screen.getByRole("button", { name: es.caFinish }));
    expect(screen.getByTestId("sesion-confirmar")).toBeInTheDocument();
    expect(alFinalizar).not.toHaveBeenCalled();
    await usuario.click(screen.getByRole("button", { name: es.caKeep }));
    expect(screen.queryByTestId("sesion-confirmar")).not.toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: es.caFinish }));
    await usuario.click(screen.getByRole("button", { name: es.caFinishYes }));
    expect(alFinalizar).toHaveBeenCalledTimes(1);
  });

  it("cuando el agente usa el token sale «¡Conectado!» y se puede finalizar sin confirmar", async () => {
    const usuario = userEvent.setup();
    const base = crearFuenteDatosMock(0);
    let creado: string | null = null;
    // Simulates that the agent used the token: the list returns it with "last used".
    const fuente: FuenteDatos = {
      ...base,
      tokens: {
        ...base.tokens,
        crear: async (...a) => {
          const r = await base.tokens.crear(...a);
          creado = r.registro.id;
          return r;
        },
        listar: async () =>
          (await base.tokens.listar()).map((x) =>
            x.id === creado ? { ...x, ultimoUso: new Date().toISOString() } : x,
          ),
      },
    };
    const alFinalizar = vi.fn();
    pintar(
      <SesionConexion
        agente="claude-code"
        nombreAgente="Claude Code"
        servidor={await servidor(fuente)}
        onFinalizar={alFinalizar}
        tiempos={{ vigilanciaSeg: 0.05 }}
      />,
      fuente,
    );
    await waitFor(() =>
      expect(screen.getByTestId("sesion-estado")).toHaveTextContent("¡Conectado!"),
    );
    await usuario.click(screen.getByRole("button", { name: es.caFinish }));
    expect(alFinalizar).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("sesion-confirmar")).not.toBeInTheDocument();
  });

  it("si se deja abierta, el token se oculta solo y queda solo «Finalizar»", async () => {
    const fuente = crearFuenteDatosMock(0);
    pintar(
      <SesionConexion
        agente="codex"
        nombreAgente="Codex (OpenAI)"
        servidor={await servidor(fuente)}
        onFinalizar={() => undefined}
        tiempos={{ visibleMin: 0.001 }}
      />,
      fuente,
    );
    expect(await screen.findByTestId("sesion-oculta")).toBeInTheDocument();
    expect(screen.queryByTestId("sesion-token")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: es.caFinish })).toBeInTheDocument();
  });

  it("«Cancelar este token y volver a configurar» revoca el token y cierra; no sale una vez conectado", async () => {
    const usuario = userEvent.setup();
    const base = crearFuenteDatosMock(0);
    const alFinalizar = vi.fn();
    const revocar = vi.spyOn(base.tokens, "revocar");
    pintar(
      <SesionConexion
        agente="codex"
        nombreAgente="Codex (OpenAI)"
        servidor={await servidor(base)}
        onFinalizar={alFinalizar}
      />,
      base,
    );
    await screen.findByTestId("sesion-token");
    // It is more discreet than "Finish" (without the main colour).
    expect(screen.getByTestId("sesion-cancelar")).not.toHaveClass("primary");
    await usuario.click(screen.getByTestId("sesion-cancelar"));
    await waitFor(() => expect(alFinalizar).toHaveBeenCalledTimes(1));
    expect(revocar).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(es.caCancelled)).toBeInTheDocument();
  });

  it("una vez conectado, el botón de cancelar ya no se ofrece", async () => {
    const base = crearFuenteDatosMock(0);
    let creado: string | null = null;
    const fuente: FuenteDatos = {
      ...base,
      tokens: {
        ...base.tokens,
        crear: async (...a) => {
          const r = await base.tokens.crear(...a);
          creado = r.registro.id;
          return r;
        },
        listar: async () =>
          (await base.tokens.listar()).map((x) =>
            x.id === creado ? { ...x, ultimoUso: new Date().toISOString() } : x,
          ),
      },
    };
    pintar(
      <SesionConexion
        agente="claude-code"
        nombreAgente="Claude Code"
        servidor={await servidor(fuente)}
        onFinalizar={() => undefined}
        tiempos={{ vigilanciaSeg: 0.05 }}
      />,
      fuente,
    );
    await waitFor(() =>
      expect(screen.getByTestId("sesion-estado")).toHaveTextContent("¡Conectado!"),
    );
    expect(screen.queryByTestId("sesion-cancelar")).not.toBeInTheDocument();
  });
});
