import { describe, expect, it, vi } from "vitest";
// "Connect your agent": server → agent → only that agent's steps; the ones not built, disabled.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ConectarAgente } from "@/componentes/servidores/ConectarAgente";
import { ConexionesOauth } from "@/componentes/servidores/ConexionesOauth";
import { AGENTES } from "@/configuracion/agentes";
import { crearFuenteDatosMock } from "@/datos/mock";
import { crearFuenteOauthMock } from "@/datos/mock/oauth";
import { es } from "@/i18n/es";
import { elegirOpcion } from "./ayudasSelector";
import { TITULAR_PRUEBA } from "./usuariosPrueba";

function pintar(activo = true, extra: React.ReactNode = null) {
  const fuente = {
    ...crearFuenteDatosMock(0),
    oauth: crearFuenteOauthMock({ latenciaMs: 0, activo, sinConexiones: true }),
  };
  return render(
    <Proveedores fuente={fuente} usuarioInicial={TITULAR_PRUEBA}>
      {extra}
      <ConectarAgente />
    </Proveedores>,
  );
}
const selectorAgente = () => screen.findByLabelText(es.caStepAgent);

describe("Conecta a tu agente", () => {
  it("primero el servidor, luego el agente; sin agente elegido no hay pasos", async () => {
    pintar();
    expect(await screen.findByRole("heading", { name: es.caTitle })).toBeInTheDocument();
    expect(await screen.findByLabelText(es.caStepServer)).toBeInTheDocument();
    await selectorAgente();
    expect(screen.queryByTestId("conectar-claude-code")).not.toBeInTheDocument();
    expect(screen.queryByTestId("conectar-chatgpt")).not.toBeInTheDocument();
  });

  /** Opens the agent list and returns a function that finds an option by name. */
  const abrirAgentes = async (usuario: ReturnType<typeof userEvent.setup>) => {
    await usuario.click(await selectorAgente());
    const lista = await screen.findByRole("listbox");
    return (n: string) => within(lista).getByRole("option", { name: new RegExp(`^${n}`) });
  };
  const apagada = (o: HTMLElement) => o.getAttribute("aria-disabled") === "true";

  it("los agentes sin pasos salen apagados con «Disponible próximamente»; Claude Code, Codex y ChatGPT, activos", async () => {
    const usuario = userEvent.setup();
    pintar();
    // ChatGPT is enabled once OAuth is known to be active (async load): wait to open with it already active.
    await selectorAgente();
    await new Promise((r) => setTimeout(r, 30));
    const opcion = await abrirAgentes(usuario);
    expect(apagada(opcion("Claude Code"))).toBe(false);
    expect(apagada(opcion("Codex"))).toBe(false);
    expect(apagada(opcion("ChatGPT"))).toBe(false);
    for (const a of AGENTES.filter((x) => !x.construido)) {
      const o = opcion(a.nombre.split(" ")[0]!);
      expect(apagada(o)).toBe(true);
      expect(o).toHaveTextContent(es.caSoon);
    }
    // A disabled one cannot be chosen.
    await usuario.click(opcion("Gemini"));
    expect(screen.queryByTestId("conectar-claude-code")).not.toBeInTheDocument();
    expect(screen.getByLabelText(es.caStepAgent)).toHaveTextContent(es.caAgentPick);
  });

  it("la lista sale pegada justo debajo del desplegable (dentro del mismo contenedor)", async () => {
    const usuario = userEvent.setup();
    pintar();
    await usuario.click(await selectorAgente());
    const lista = await screen.findByRole("listbox");
    expect(lista.parentElement).toBe(screen.getByLabelText(es.caStepAgent).parentElement);
    expect(lista.previousElementSibling).toBe(screen.getByLabelText(es.caStepAgent));
  });

  it("con el teclado: ↓ abre, ↓ mueve, Enter elige (Codex) y Escape cierra", async () => {
    const usuario = userEvent.setup();
    pintar();
    (await selectorAgente()).focus();
    await new Promise((r) => setTimeout(r, 30)); // ChatGPT already on (OAuth active in the mock)
    await usuario.keyboard("{ArrowDown}");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    // Opens with the first active option (Claude Code); ↓ goes to ChatGPT, ↓ to Codex and Enter chooses it.
    await usuario.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(await screen.findByTestId("conectar-codex")).toBeInTheDocument();
    await usuario.keyboard("{ArrowDown}");
    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("Codex: salen sus dos pasos (variable + codex mcp add) y el bloque config.toml, no los de otros agentes", async () => {
    const usuario = userEvent.setup();
    pintar();
    await elegirOpcion(usuario, es.caStepAgent, "Codex");
    expect(await screen.findByTestId("conectar-codex")).toBeInTheDocument();
    expect(screen.getByText(/export JHESCLUSA_TOKEN='<TOKEN>'/)).toBeInTheDocument();
    expect(screen.getByText(/codex mcp add jhesclusa-[a-z0-9-]+ --url /)).toHaveTextContent(
      "--bearer-token-env-var JHESCLUSA_TOKEN",
    );
    expect(screen.getByText(/\[mcp_servers\.jhesclusa-/)).toBeInTheDocument();
    expect(screen.queryByText(/claude mcp add/)).not.toBeInTheDocument();
    await elegirOpcion(usuario, "Tipo de comando", "Con secretos ocultos");
    expect(screen.getByText(/read -rs JHESCLUSA_TOKEN/)).toBeInTheDocument();
  });

  it("con OAuth apagado, ChatGPT sale apagado también", async () => {
    const usuario = userEvent.setup();
    pintar(false);
    await selectorAgente();
    await new Promise((r) => setTimeout(r, 30));
    const opcion = await abrirAgentes(usuario);
    expect(apagada(opcion("ChatGPT"))).toBe(true);
  });

  it("Claude Code: salen sus pasos (sistema, tipo de comando) y no los de ChatGPT", async () => {
    const usuario = userEvent.setup();
    pintar();
    await elegirOpcion(usuario, es.caStepAgent, "Claude Code");
    expect(await screen.findByLabelText("Sistema operativo")).toBeInTheDocument();
    expect(await screen.findByText(/claude mcp add/)).toBeInTheDocument();
    expect(screen.queryByTestId("conectar-chatgpt")).not.toBeInTheDocument();
  });

  it("ChatGPT: una nota de planes (Free/Go no; desde Plus sí), los pasos y la URL, SIN selector de plan", async () => {
    const usuario = userEvent.setup();
    const escribir = vi.spyOn(navigator.clipboard, "writeText");
    pintar();
    await selectorAgente();
    await new Promise((r) => setTimeout(r, 30));
    await elegirOpcion(usuario, es.caStepAgent, "ChatGPT");
    expect(screen.getByTestId("cg-nota")).toHaveTextContent(/Free \/ Go.*no permiten.*Plus/);
    expect(screen.queryByLabelText(/plan de ChatGPT/)).not.toBeInTheDocument();
    expect(await screen.findByTestId("cg-url")).toHaveTextContent(/\/mcp\/[a-z0-9-]+$/);
    expect(screen.queryByLabelText("Sistema operativo")).not.toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: es.cgCopy }));
    expect(escribir).toHaveBeenCalledWith(expect.stringMatching(/\/mcp\//));
    expect(await screen.findByText(es.cgCopied)).toBeInTheDocument();
  });

  it("lista de conexiones vacía: dice que no hay ninguna y manda a conectar más abajo", async () => {
    pintar(true, <ConexionesOauth />);
    expect(await screen.findByText(/Todavía no has conectado ningún agente/)).toBeInTheDocument();
  });
});
