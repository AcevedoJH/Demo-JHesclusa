// Interface: OAuth consent screen, list of connections with "Revoke" and resuming after sign-in.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { Consentimiento } from "@/componentes/pantallas/Consentimiento";
import { ConexionesOauth } from "@/componentes/servidores/ConexionesOauth";
import { ErrorFuente } from "@/datos/errores";
import { crearFuenteDatosMock } from "@/datos/mock";
import { crearFuenteOauthMock } from "@/datos/mock/oauth";
import type { FuenteDatos } from "@/datos/fuente";
import { destinoReanudarOauth, peticionOauthPendiente, retornoSeguro } from "@/lib/oauthRetorno";
import { TITULAR_PRUEBA } from "./usuariosPrueba";

const CONSULTA = "client_id=https%3A%2F%2Fchatgpt.com%2Fc.json&state=xyz&resource=x&sig=abc";

function fuenteCon(oauth = crearFuenteOauthMock({ latenciaMs: 0 })): FuenteDatos {
  return { ...crearFuenteDatosMock(0), oauth };
}

function pantalla(componente: React.ReactNode, fuente: FuenteDatos = fuenteCon()) {
  return render(
    <Proveedores fuente={fuente} usuarioInicial={TITULAR_PRUEBA}>
      {componente}
    </Proveedores>,
  );
}

const asignar = vi.fn();
beforeEach(() => {
  asignar.mockClear();
  window.history.replaceState(null, "", `/consent?${CONSULTA}`);
  // jsdom does not allow navigation: `location` is replaced by a double with `assign` and `replace`.
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      ...window.location,
      search: `?${CONSULTA}`,
      assign: asignar,
      replace: asignar,
    },
  });
});

describe("pantalla de consentimiento", () => {
  it("dice quién pide, a qué servidor, lo que podrá y lo que NO podrá hacer", async () => {
    pantalla(<Consentimiento />);
    expect(
      await screen.findByRole("heading", { name: "Dar acceso a ChatGPT" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/chatgpt\.com/)).toBeInTheDocument();
    expect(screen.getAllByText(/Instagram RecuperaFit/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/Leer: consultar información de/)).toBeChecked();
    expect(screen.getByLabelText(/Proponer: dejar propuestas/)).toBeChecked();
    expect(screen.getByText("Publicar nada sin que tú lo apruebes.")).toBeInTheDocument();
    // Both buttons exist and neither is hidden or disabled at first.
    expect(screen.getByRole("button", { name: "Permitir acceso" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "No permitir" })).toBeEnabled();
  });

  it("permitir vuelve a la aplicación con el código; negar, con el error", async () => {
    const usuario = userEvent.setup();
    pantalla(<Consentimiento />);
    await usuario.click(await screen.findByRole("button", { name: "Permitir acceso" }));
    await waitFor(() => expect(asignar).toHaveBeenCalled());
    const ok = new URL(asignar.mock.calls[0]![0] as string);
    expect(ok.origin).toBe("https://chatgpt.com");
    expect(ok.searchParams.get("code")).toBeTruthy();
    expect(ok.searchParams.get("state")).toBe("xyz");
  });

  it("negar enseña «Acceso denegado» (no se queda en la pantalla) y permite volver a la aplicación con access_denied", async () => {
    const usuario = userEvent.setup();
    pantalla(<Consentimiento />);
    await usuario.click(await screen.findByRole("button", { name: "No permitir" }));
    expect(await screen.findByRole("heading", { name: "Acceso denegado" })).toBeInTheDocument();
    expect(screen.getByText(/No se ha conectado nada/)).toBeInTheDocument();
    // The decision buttons and the red error notice are gone.
    expect(screen.queryByRole("button", { name: "Permitir acceso" })).toBeNull();
    expect(screen.queryByText(/No se ha podido completar/)).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Volver a ChatGPT" }));
    expect(new URL(asignar.mock.calls[0]![0] as string).searchParams.get("error")).toBe(
      "access_denied",
    );
  });

  it("negar enseña «Acceso denegado» aunque el servidor falle al negar (no concede nada)", async () => {
    const usuario = userEvent.setup();
    const oauth = crearFuenteOauthMock({ latenciaMs: 0 });
    vi.spyOn(oauth, "decidir").mockRejectedValue(new ErrorFuente("servidor"));
    pantalla(<Consentimiento />, fuenteCon(oauth));
    await usuario.click(await screen.findByRole("button", { name: "No permitir" }));
    expect(await screen.findByRole("heading", { name: "Acceso denegado" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Volver a ChatGPT/ })).toBeNull();
    expect(asignar).not.toHaveBeenCalled();
  });

  it("los permisos salen del servidor concreto: enseñan SUS herramientas, no un texto genérico", async () => {
    pantalla(<Consentimiento />);
    await screen.findByRole("heading", { name: "Dar acceso a ChatGPT" });
    expect(screen.getByText("get_scheduled_post_status")).toBeInTheDocument();
    expect(screen.getByText("schedule_instagram_post")).toBeInTheDocument();
  });

  it("se puede dar MENOS: quitar «Proponer» concede solo lectura; sin ningún permiso no se puede permitir", async () => {
    const usuario = userEvent.setup();
    const oauth = crearFuenteOauthMock({ latenciaMs: 0 });
    const decidir = vi.spyOn(oauth, "decidir");
    pantalla(<Consentimiento />, fuenteCon(oauth));
    await usuario.click(await screen.findByLabelText(/Proponer: dejar propuestas/));
    await usuario.click(screen.getByRole("button", { name: "Permitir acceso" }));
    await waitFor(() => expect(decidir).toHaveBeenCalledWith(CONSULTA, true, ["mcp:read"]));
  });

  it("sin ningún permiso marcado, «Permitir acceso» está desactivado", async () => {
    const usuario = userEvent.setup();
    pantalla(<Consentimiento />);
    await usuario.click(await screen.findByLabelText(/Leer: consultar información de/));
    await usuario.click(screen.getByLabelText(/Proponer: dejar propuestas/));
    expect(screen.getByRole("button", { name: "Permitir acceso" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "No permitir" })).toBeEnabled();
  });

  it("sin 2FA fuerte avisa y no deja permitir (pero sí negar)", async () => {
    pantalla(
      <Consentimiento />,
      fuenteCon(crearFuenteOauthMock({ latenciaMs: 0, dosFactoresOk: false })),
    );
    expect(await screen.findByText(/verificación en dos pasos/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Permitir acceso" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "No permitir" })).toBeEnabled();
  });

  it("una petición inválida (servidor ajeno, caducada…) lo dice sin enseñar nada del servidor", async () => {
    const oauth = crearFuenteOauthMock({ latenciaMs: 0 });
    oauth.ver = async () => {
      const { ErrorFuente } = await import("@/datos/errores");
      throw new ErrorFuente("no_existe");
    };
    pantalla(<Consentimiento />, fuenteCon(oauth));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no es válida|no es tuyo/);
    expect(screen.queryByRole("button", { name: "Permitir acceso" })).not.toBeInTheDocument();
  });
});

describe("conexiones OAuth en «Tokens y conexión»", () => {
  it("lista las conexiones y revocar pide confirmación y la marca como revocada", async () => {
    const usuario = userEvent.setup();
    pantalla(<ConexionesOauth />);
    const vivas = await screen.findByRole("button", { name: /Revocar: ChatGPT → Instagram/ });
    expect(screen.getAllByText("chatgpt.com").length).toBeGreaterThan(0);
    await usuario.click(vivas);
    const ventana = await screen.findByRole("dialog");
    expect(within(ventana).getByText(/dejará de tener acceso/)).toBeInTheDocument();
    await usuario.click(within(ventana).getByRole("button", { name: "Revocar" }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Revocar: ChatGPT/ })).not.toBeInTheDocument(),
    );
    expect(screen.getAllByText("Revocado").length).toBeGreaterThan(1);
  });

  it("una conexión revocada se puede borrar de la lista (y la viva no tiene «Borrar»)", async () => {
    const usuario = userEvent.setup();
    pantalla(<ConexionesOauth />);
    await usuario.click(
      await screen.findByRole("button", { name: /Revocar: ChatGPT → Instagram/ }),
    );
    await usuario.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Revocar" }),
    );
    // The mock one that was already revoked has it too: now there are two "Delete".
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: /Borrar: ChatGPT → Instagram/ })).toHaveLength(
        2,
      ),
    );
    const botones = screen.getAllByRole("button", { name: /Borrar: ChatGPT → Instagram/ });
    await usuario.click(botones[0]!);
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: /Borrar: ChatGPT → Instagram/ })).toHaveLength(
        1,
      ),
    );
  });

  it("con el servidor OAuth apagado y sin historial, la sección no aparece", async () => {
    const { container } = pantalla(
      <ConexionesOauth />,
      fuenteCon({
        ...crearFuenteOauthMock({ latenciaMs: 0 }),
        conexiones: async () => ({ activo: false, items: [] }),
      }),
    );
    await waitFor(() => expect(container.querySelector("h2")).toBeNull());
  });
});

describe("reanudar la petición tras entrar (sin redirección abierta)", () => {
  it("vuelve a pedir acceso con los parámetros ORIGINALES, sin la firma caducada", () => {
    const q =
      "response_type=code&client_id=https%3A%2F%2Fchatgpt.com%2Fc.json&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fr&scope=mcp%3Aread&state=s&code_challenge=abc&code_challenge_method=S256&resource=http%3A%2F%2Flocalhost%3A3000%2Fmcp%2Fxx&exp=1&ba_iat=2&ba_param=ba_iat&sig=firma&volver=https%3A%2F%2Fmalo.example";
    const destino = destinoReanudarOauth(`?${q}`);
    expect(destino?.startsWith("/api/auth/oauth2/authorize?")).toBe(true);
    const p = new URL(destino!, "http://x").searchParams;
    expect(p.get("client_id")).toBe("https://chatgpt.com/c.json");
    for (const ajeno of ["sig", "exp", "ba_iat", "ba_param", "volver"])
      expect(p.has(ajeno)).toBe(false);
  });

  it("una dirección sin petición OAuth completa no reanuda nada", () => {
    expect(destinoReanudarOauth("")).toBeNull();
    expect(destinoReanudarOauth("?volver=/inbox")).toBeNull();
    expect(peticionOauthPendiente("?response_type=token&client_id=a&resource=b")).toBeNull();
  });

  it("solo se vuelve a la aplicación por http(s)", () => {
    expect(retornoSeguro("https://chatgpt.com/connector/oauth/retorno?code=1")).toBe(true);
    expect(retornoSeguro("javascript:alert(1)")).toBe(false);
    expect(retornoSeguro("//malo.example")).toBe(false);
  });
});
