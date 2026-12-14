// Página de un servidor (BE-5, paso 5.7, primera entrega): cabecera, pestañas accesibles, resumen y herramientas
// con permisos por herramienta. Con la fuente de ejemplo.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaginaServidor } from "@/componentes/servidores/PaginaServidor";
import { Servidores } from "@/componentes/servidores/Servidores";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { ErrorFuente } from "@/datos/errores";
import { crearFuenteDatosMock } from "@/datos/mock";
import { ProveedorSesion } from "@/datos/sesion";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/servers/s-instagram",
  useSearchParams: () => new URLSearchParams(),
}));

function renderizar(id = "s-instagram", fuente: FuenteDatos = crearFuenteDatosMock(0)) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <PaginaServidor id={id} />
      </ProveedorDatos>
    </Proveedores>,
  );
}
/** Fuente de ejemplo con algo de `servidores` sustituido. */
function conServidores(cambios: Partial<FuenteDatos["servidores"]>): FuenteDatos {
  const base = crearFuenteDatosMock(0);
  return { ...base, servidores: { ...base.servidores, ...cambios } };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  push.mockClear();
});

describe("cabecera y resumen", () => {
  it("muestra el nombre, quién lo opera, su estado y su dirección en el gateway", async () => {
    renderizar();
    expect(
      await screen.findByRole("heading", { level: 2, name: "Instagram RecuperaFit" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Plataforma")).toBeInTheDocument();
    expect(screen.getAllByText("En línea").length).toBeGreaterThan(0);
    expect(screen.getByText("/mcp/instagram")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /servidores MCP/i })).toHaveAttribute(
      "href",
      "/servers",
    );
  });

  it("el resumen enseña la categoría, el tipo y las herramientas; y deja ir a la bandeja", async () => {
    renderizar();
    const panel = await screen.findByRole("tabpanel");
    expect(within(panel).getByText("Redes sociales")).toBeInTheDocument();
    expect(within(panel).getByText("approval-queue")).toBeInTheDocument();
    expect(within(panel).getByText("Herramientas").nextElementSibling).toHaveTextContent("2");
    expect(within(panel).getByRole("link", { name: "Ir a la bandeja" })).toHaveAttribute(
      "href",
      "/inbox",
    );
  });

  it("«Comprobar ahora» vuelve a comprobar el servidor y lo dice", async () => {
    const usuario = userEvent.setup();
    const comprobar = vi.fn(
      async () => await crearFuenteDatosMock(0).servidores.obtener("s-instagram"),
    );
    renderizar("s-instagram", conServidores({ comprobar }));
    await usuario.click(await screen.findByRole("button", { name: "Comprobar ahora" }));
    expect(comprobar).toHaveBeenCalledWith("s-instagram");
    expect(await screen.findByText("Comprobación realizada")).toBeInTheDocument();
  });

  it("un servidor sin respuesta lo explica; uno desconectado no se puede comprobar ni explorar", async () => {
    renderizar("s-ejemplo");
    expect(await screen.findByText(/no responde ahora mismo/)).toBeInTheDocument();
    expect(screen.getAllByText("Sin respuesta").length).toBeGreaterThan(0);
    expect(screen.getByText("Externo · declaración firmada")).toBeInTheDocument();
  });

  it("desconectado: nota clara, comprobación desactivada y las herramientas ni se piden", async () => {
    const usuario = userEvent.setup();
    const base = crearFuenteDatosMock(0);
    await base.servidores.desconectar("s-instagram");
    const herramientas = vi.spyOn(base.servidores, "herramientas");
    renderizar("s-instagram", base);
    expect(await screen.findByText(/está desconectado/)).toBeInTheDocument();
    expect(screen.getAllByText("Desconectado").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Comprobar ahora" })).toBeDisabled();
    await usuario.click(screen.getByRole("tab", { name: "Herramientas" }));
    expect(screen.getByText(/está desconectado/)).toBeInTheDocument();
    expect(herramientas).not.toHaveBeenCalled();
  });

  it("un servidor que no existe (o no es tuyo) lo dice y deja volver; un fallo permite reintentar", async () => {
    const usuario = userEvent.setup();
    const { unmount } = renderizar("no-existe");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Este servidor no existe o no es tuyo.",
    );
    expect(screen.getByRole("link", { name: /servidores MCP/i })).toBeInTheDocument();
    unmount();
    let llamadas = 0;
    renderizar(
      "s-instagram",
      conServidores({
        obtener: async (id) => {
          llamadas += 1;
          if (llamadas === 1) throw new ErrorFuente("servidor");
          return crearFuenteDatosMock(0).servidores.obtener(id);
        },
      }),
    );
    const aviso = await screen.findByRole("alert");
    await usuario.click(within(aviso).getByRole("button", { name: "Reintentar" }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Instagram RecuperaFit" }),
    ).toBeInTheDocument();
  });
});

describe("pestañas (patrón accesible)", () => {
  it("cada pestaña enlaza con su panel; solo la activa entra en el Tab; se navega con flechas, Inicio y Fin", async () => {
    const usuario = userEvent.setup();
    renderizar();
    const lista = await screen.findByRole("tablist", {
      name: "Secciones de «Instagram RecuperaFit»",
    });
    const resumen = within(lista).getByRole("tab", { name: "Resumen" });
    const herramientas = within(lista).getByRole("tab", { name: "Herramientas" });
    const bandeja = within(lista).getByRole("tab", { name: "Bandeja" });
    expect(resumen).toHaveAttribute("aria-selected", "true");
    expect(resumen).not.toHaveAttribute("tabindex", "-1");
    expect(herramientas).toHaveAttribute("tabindex", "-1");
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", resumen.id);
    expect(resumen).toHaveAttribute("aria-controls", panel.id);

    resumen.focus();
    await usuario.keyboard("{ArrowRight}");
    expect(herramientas).toHaveFocus();
    expect(herramientas).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", herramientas.id);
    await usuario.keyboard("{ArrowRight}");
    expect(within(lista).getByRole("tab", { name: "Actividad" })).toHaveFocus();
    await usuario.keyboard("{ArrowRight}");
    expect(bandeja).toHaveFocus();
    await usuario.keyboard("{ArrowRight}");
    const ajustes = within(lista).getByRole("tab", { name: "Ajustes" });
    expect(ajustes).toHaveFocus();
    await usuario.keyboard("{ArrowRight}"); // da la vuelta
    expect(resumen).toHaveFocus();
    await usuario.keyboard("{End}");
    expect(ajustes).toHaveFocus();
    await usuario.keyboard("{Home}");
    expect(resumen).toHaveFocus();
    await usuario.keyboard("{ArrowLeft}");
    expect(ajustes).toHaveFocus();
  });
});

describe("herramientas y permisos", () => {
  async function abrirHerramientas(fuente?: FuenteDatos) {
    const usuario = userEvent.setup();
    renderizar("s-instagram", fuente);
    await usuario.click(await screen.findByRole("tab", { name: "Herramientas" }));
    await screen.findByText("schedule_instagram_post");
    return usuario;
  }
  const interruptor = (nombre: string) =>
    screen.getByRole("switch", { name: `Permitir a los agentes la herramienta «${nombre}»` });

  it("lista las herramientas del servidor con un interruptor por herramienta, todas permitidas al principio", async () => {
    await abrirHerramientas();
    expect(interruptor("schedule_instagram_post")).toBeChecked();
    expect(interruptor("get_scheduled_post_status")).toBeChecked();
    expect(screen.getByText(/Todas las herramientas están permitidas/)).toBeInTheDocument();
    expect(screen.queryByText("Bloqueada para los agentes")).toBeNull();
    expect(screen.queryByRole("button", { name: /Permitir todas/ })).toBeNull();
  });

  it("bloquear una herramienta guarda una lista con las demás, la marca y avisa de que las nuevas quedarán bloqueadas", async () => {
    const base = crearFuenteDatosMock(0);
    const fijar = vi.spyOn(base.servidores, "fijarPoliticaHerramientas");
    const usuario = await abrirHerramientas(base);
    await usuario.click(interruptor("schedule_instagram_post"));
    await waitFor(() => expect(interruptor("schedule_instagram_post")).not.toBeChecked());
    expect(fijar).toHaveBeenCalledWith("s-instagram", ["get_scheduled_post_status"]);
    expect(screen.getByText("Permisos guardados")).toBeInTheDocument();
    expect(screen.getByText("Bloqueada para los agentes")).toBeInTheDocument();
    expect(interruptor("get_scheduled_post_status")).toBeChecked();
    expect(screen.getByText(/Solo están permitidas las marcadas/)).toBeInTheDocument();
  });

  it("volver a permitirla la añade a la lista; «Permitir todas, también las futuras» quita la lista", async () => {
    const base = crearFuenteDatosMock(0);
    const fijar = vi.spyOn(base.servidores, "fijarPoliticaHerramientas");
    const usuario = await abrirHerramientas(base);
    await usuario.click(interruptor("schedule_instagram_post"));
    await waitFor(() => expect(interruptor("schedule_instagram_post")).not.toBeChecked());
    await usuario.click(interruptor("schedule_instagram_post"));
    await waitFor(() => expect(interruptor("schedule_instagram_post")).toBeChecked());
    expect(fijar).toHaveBeenLastCalledWith("s-instagram", [
      "get_scheduled_post_status",
      "schedule_instagram_post",
    ]);
    await usuario.click(
      screen.getByRole("button", { name: "Permitir todas, también las futuras" }),
    );
    await waitFor(() =>
      expect(screen.getByText(/Todas las herramientas están permitidas/)).toBeInTheDocument(),
    );
    expect(fijar).toHaveBeenLastCalledWith("s-instagram", null);
    expect(await base.servidores.politicaHerramientas("s-instagram")).toBeNull();
  });

  it("los permisos que ya tenía el servidor se ven al abrir la página", async () => {
    const base = crearFuenteDatosMock(0);
    await base.servidores.fijarPoliticaHerramientas("s-instagram", ["get_scheduled_post_status"]);
    await abrirHerramientas(base);
    expect(interruptor("schedule_instagram_post")).not.toBeChecked();
    expect(interruptor("get_scheduled_post_status")).toBeChecked();
    expect(screen.getByText("Bloqueada para los agentes")).toBeInTheDocument();
  });

  it("si no se puede guardar (p. ej. sin 2FA) lo dice y el interruptor no cambia", async () => {
    const usuario = await abrirHerramientas(
      conServidores({
        fijarPoliticaHerramientas: async () => {
          throw new ErrorFuente("sin_2fa");
        },
      }),
    );
    await usuario.click(interruptor("schedule_instagram_post"));
    expect(await screen.findByText(/verificación en dos pasos/i)).toBeInTheDocument();
    expect(interruptor("schedule_instagram_post")).toBeChecked();
    expect(screen.queryByText("Bloqueada para los agentes")).toBeNull();
  });

  it("mientras se guarda, los interruptores quedan desactivados (no se mandan dos cambios a la vez)", async () => {
    let soltar: () => void = () => {};
    const usuario = await abrirHerramientas(
      conServidores({
        fijarPoliticaHerramientas: (_id, p) =>
          new Promise((resolver) => {
            soltar = () => resolver(p);
          }),
      }),
    );
    await usuario.click(interruptor("schedule_instagram_post"));
    expect(interruptor("get_scheduled_post_status")).toBeDisabled();
    soltar();
    await waitFor(() => expect(interruptor("get_scheduled_post_status")).toBeEnabled());
  });

  it("si el servidor no responde, lo dice con «Reintentar» y no enseña interruptores", async () => {
    const usuario = userEvent.setup();
    renderizar(
      "s-instagram",
      conServidores({
        herramientas: async () => {
          throw new ErrorFuente("servidor");
        },
      }),
    );
    await usuario.click(await screen.findByRole("tab", { name: "Herramientas" }));
    // Un fallo general (servidor caído) se explica con su causa; el botón permite reintentar.
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent(/El servidor no ha podido responder/);
    expect(within(aviso).getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
  });
});

describe("actividad y bandeja", () => {
  it("la actividad se lista y «Cargar más» añade la página siguiente", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("tab", { name: "Actividad" }));
    const region = await screen.findByRole("region", {
      name: "Actividad de «Instagram RecuperaFit»",
    });
    expect(within(region).getAllByRole("row")).toHaveLength(1 + 5);
    await usuario.click(screen.getByRole("button", { name: "Cargar más" }));
    await waitFor(() => expect(within(region).getAllByRole("row")).toHaveLength(1 + 8));
    expect(screen.queryByRole("button", { name: "Cargar más" })).toBeNull();
  });

  it("un fallo al cargar la actividad se puede reintentar", async () => {
    const usuario = userEvent.setup();
    let falla = true;
    const base = crearFuenteDatosMock(0);
    renderizar(
      "s-instagram",
      conServidores({
        actividad: async (id, c) => {
          if (falla) throw new ErrorFuente("servidor");
          return base.servidores.actividad(id, c);
        },
      }),
    );
    await usuario.click(await screen.findByRole("tab", { name: "Actividad" }));
    const aviso = await screen.findByRole("alert");
    falla = false;
    await usuario.click(within(aviso).getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("region", { name: /Actividad de/ })).toBeInTheDocument();
  });

  it("la bandeja del servidor enseña sus contadores y deja ir a la bandeja; un servidor sin cola no la tiene", async () => {
    const usuario = userEvent.setup();
    const { unmount } = renderizar();
    await usuario.click(await screen.findByRole("tab", { name: "Bandeja" }));
    const panel = await screen.findByRole("tabpanel");
    expect(await within(panel).findByText("Pendientes de aprobar")).toBeInTheDocument();
    expect(within(panel).getByText("Publicadas").nextElementSibling).toHaveTextContent("14");
    unmount();
    const base = crearFuenteDatosMock(0);
    renderizar(
      "s-instagram",
      conServidores({
        obtener: async (id) => ({ ...(await base.servidores.obtener(id)), tipo: "generic" }),
      }),
    );
    await screen.findByRole("tab", { name: "Actividad" });
    expect(screen.queryByRole("tab", { name: "Bandeja" })).toBeNull();
  });
});

describe("ajustes del servidor", () => {
  const TITULAR = { correo: "t@e.com", nombre: "Titular", rol: "owner", permisos: [] };
  const largo = "a".repeat(40);
  async function abrirAjustes(rol = "owner") {
    sessionStorage.setItem("jah-sesion-demo", JSON.stringify({ ...TITULAR, rol }));
    const fuente = crearFuenteDatosMock(0); // después de fijar la sesión: la lee al crearse
    const usuario = userEvent.setup();
    render(
      <Proveedores>
        <ProveedorDatos fuente={fuente}>
          <ProveedorSesion>
            <PaginaServidor id="s-instagram" />
          </ProveedorSesion>
        </ProveedorDatos>
      </Proveedores>,
    );
    await usuario.click(await screen.findByRole("tab", { name: "Ajustes" }));
    await screen.findByRole("heading", { name: "Datos del servidor" });
    return usuario;
  }

  it("cambia el nombre y la categoría, y la cabecera lo refleja", async () => {
    const usuario = await abrirAjustes();
    const guardar = screen.getAllByRole("button", { name: "Guardar" })[0]!;
    expect(guardar).toBeDisabled();
    const nombre = screen.getByLabelText("Nombre");
    await usuario.clear(nombre);
    await usuario.type(nombre, "Mi Instagram");
    await usuario.selectOptions(screen.getByLabelText("Categoría"), "otros");
    await usuario.click(guardar);
    expect(await screen.findByText("Cambios guardados")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Mi Instagram" })).toBeInTheDocument();
  });

  it("anota la fecha del token (se ve cuántos días le quedan), la rechaza si es futura y se puede borrar", async () => {
    const usuario = await abrirAjustes();
    expect(screen.getByRole("status")).toHaveTextContent("Al token le quedan 20 días.");
    const campo = screen.getByLabelText("Fecha de emisión del token");
    await usuario.clear(campo);
    await usuario.type(campo, "2099-01-01");
    const botones = screen.getAllByRole("button", { name: "Guardar" });
    await usuario.click(botones[1]!);
    expect(await screen.findByText(/Esa fecha no vale/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Borrar la fecha" }));
    expect(await screen.findByText(/Sin fecha anotada/)).toBeInTheDocument();
  });

  it("rota las credenciales: exige contraseña, vacía los campos y no muestra nada guardado", async () => {
    const usuario = await abrirAjustes();
    const cambiar = screen.getByRole("button", { name: "Cambiar credenciales" });
    expect(cambiar).toBeDisabled();
    await usuario.type(screen.getByLabelText("Nuevo token de administración"), largo);
    await usuario.type(
      screen.getByLabelText("Confirma con tu contraseña para firmar la declaración"),
      "mi-clave",
    );
    await usuario.click(cambiar);
    expect(await screen.findByText("Credenciales cambiadas")).toBeInTheDocument();
    expect(screen.getByLabelText("Nuevo token de administración")).toHaveValue("");
  });

  it("si el servidor no acepta el token nuevo, dice cuál y no cambia nada", async () => {
    const usuario = await abrirAjustes();
    await usuario.type(screen.getByLabelText("Nuevo token del MCP"), `rechazado${largo}`);
    await usuario.type(
      screen.getByLabelText("Confirma con tu contraseña para firmar la declaración"),
      "mi-clave",
    );
    await usuario.click(screen.getByRole("button", { name: "Cambiar credenciales" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/campo: mcp_token/);
  });

  it("quien no es titular puede ver los ajustes pero no cambiar credenciales", async () => {
    await abrirAjustes("user");
    expect(
      screen.getByText("Solo la persona titular puede cambiar las credenciales."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cambiar credenciales" })).toBeNull();
  });
});

describe("conectar, desconectar y eliminar", () => {
  it("desconectar pide confirmación (con «No volver a mostrar») y luego se puede volver a conectar", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Desconectar" }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText("¿Desconectar este servidor?")).toBeInTheDocument();
    await usuario.click(within(dialogo).getByRole("button", { name: "Desconectar" }));
    expect(await screen.findByText("Servidor desconectado")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Conectar" })).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Conectar" }));
    expect(await screen.findByText("Servidor conectado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Desconectar" })).toBeInTheDocument();
  });

  it("marcar «No volver a mostrar» guarda la preferencia y la próxima vez desconecta sin preguntar", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    renderizar("s-instagram", fuente);
    await usuario.click(await screen.findByRole("button", { name: "Desconectar" }));
    const dialogo = await screen.findByRole("dialog");
    await usuario.click(within(dialogo).getByRole("checkbox"));
    await usuario.click(within(dialogo).getByRole("button", { name: "Desconectar" }));
    await screen.findByRole("button", { name: "Conectar" });
    await waitFor(async () =>
      expect((await fuente.ajustes.obtener()).confirmaciones.desconectarServidor).toBe(false),
    );
    await usuario.click(screen.getByRole("button", { name: "Conectar" }));
    await usuario.click(await screen.findByRole("button", { name: "Desconectar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByRole("button", { name: "Conectar" })).toBeInTheDocument();
  });

  it("eliminar: primero el impacto, luego escribir el nombre exacto; después vuelve a la lista", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Eliminar servidor…" }));
    const dialogo = await screen.findByRole("dialog");
    expect(
      await within(dialogo).findByText(/Publicaciones pendientes de aprobar/),
    ).toBeInTheDocument();
    await usuario.click(within(dialogo).getByRole("button", { name: "Continuar" }));
    const borrar = within(dialogo).getByRole("button", { name: "Eliminar para siempre" });
    expect(borrar).toBeDisabled();
    await usuario.type(within(dialogo).getByLabelText(/Escribe/), "instagram recuperafit");
    expect(borrar).toBeDisabled(); // distingue mayúsculas
    await usuario.clear(within(dialogo).getByLabelText(/Escribe/));
    await usuario.type(within(dialogo).getByLabelText(/Escribe/), "Instagram RecuperaFit");
    expect(borrar).toBeEnabled();
    await usuario.click(borrar);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/servers"));
    expect(await screen.findByText("Servidor eliminado")).toBeInTheDocument();
  });

  it("cancelar en la primera ventana no elimina nada", async () => {
    const usuario = userEvent.setup();
    const eliminar = vi.fn();
    renderizar("s-instagram", conServidores({ eliminar }));
    await usuario.click(await screen.findByRole("button", { name: "Eliminar servidor…" }));
    const dialogo = await screen.findByRole("dialog");
    await usuario.click(await within(dialogo).findByRole("button", { name: "Cancelar" }));
    expect(eliminar).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("desde la lista de servidores", () => {
  it("cada servidor tiene un enlace «Gestionar» a su página", async () => {
    render(
      <Proveedores>
        <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
          <Servidores />
        </ProveedorDatos>
      </Proveedores>,
    );
    const enlaces = await screen.findAllByRole("link", { name: "Gestionar" });
    expect(enlaces.map((e) => e.getAttribute("href"))).toEqual([
      "/servers/s-instagram",
      "/servers/s-ejemplo",
    ]);
  });
});
