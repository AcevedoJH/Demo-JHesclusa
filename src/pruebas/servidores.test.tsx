// Tests of the server, catalogue and settings screens (with the sample data sources).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";

// In tests there is no real Next.js router.
// The gateway is no longer behind Access; a test forces the opposite to check the owner's branch.
const flags = vi.hoisted(() => ({ acceso: false }));
vi.mock("@/configuracion/sitio", async (original) => ({
  ...(await original<typeof import("@/configuracion/sitio")>()),
  get GATEWAY_DETRAS_DE_ACCESS() {
    return flags.acceso;
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/servers",
  useSearchParams: () => new URLSearchParams(),
}));
import { PaginaPreferencias } from "@/componentes/servidores/PaginaPreferencias";
import { AjustesAvisos } from "@/componentes/servidores/AjustesAvisos";
import { elegirOpcion } from "./ayudasSelector";
import { PaginaTokens } from "@/componentes/servidores/PaginaTokens";
import { Catalogo } from "@/componentes/servidores/Catalogo";
import { Servidores } from "@/componentes/servidores/Servidores";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { ProveedorSesion } from "@/datos/sesion";
import { crearFuenteDatosMock } from "@/datos/mock";
import { CODIGO_2FA_DEMO } from "@/datos/mock/cuenta";
import { fijarPreferenciasHora, formatoHoraActual, zonaActual } from "@/lib/zonaHoraria";

/** Wraps the screen with the providers and sample sources without pauses. */
function renderizar(pantalla: ReactNode, fuente: FuenteDatos = crearFuenteDatosMock(0)) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorSesion>{pantalla}</ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

/** Sample source whose account ALREADY has two-step verification (needed to add an external server). */
async function fuenteCon2FA(): Promise<FuenteDatos> {
  const fuente = crearFuenteDatosMock(0);
  await fuente.cuenta.iniciarDosFactores("cualquiera");
  await fuente.cuenta.confirmarDosFactores(CODIGO_2FA_DEMO);
  return fuente;
}

beforeEach(() => {
  flags.acceso = false;
  localStorage.clear();
  sessionStorage.clear();
});

const TITULAR = { correo: "titular@ejemplo.com", nombre: "Titular", rol: "owner", permisos: [] };

describe("Servidores", () => {
  it("lista los servidores con su insignia de origen", async () => {
    renderizar(<Servidores />);
    const filas = await screen.findAllByRole("row");
    expect(filas).toHaveLength(3); // header + 2 servers
    expect(within(filas[1]!).getByText("Plataforma")).toBeInTheDocument();
    expect(within(filas[2]!).getByText("Externo · declaración firmada")).toBeInTheDocument();
    expect(within(filas[1]!).getByText("/mcp/instagram")).toBeInTheDocument();
  });

  it("un servidor DESCONECTADO sale como «Desconectado» en la lista (no «En línea») y sin «Explorar»", async () => {
    const fuente = crearFuenteDatosMock(0);
    await fuente.servidores.desconectar("s-instagram");
    renderizar(<Servidores />, fuente);
    const filas = await screen.findAllByRole("row");
    const fila = filas[1]!;
    expect(within(fila).getByText("Desconectado")).toBeInTheDocument();
    expect(within(fila).queryByText("En línea")).not.toBeInTheDocument();
    expect(within(fila).queryByRole("button", { name: "Explorar" })).not.toBeInTheDocument();
    expect(within(fila).queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    // "Manage" is still available: from there it is reconnected.
    expect(within(fila).getByRole("link", { name: "Gestionar" })).toBeInTheDocument();
  });

  it("«Explorar» muestra las herramientas del servidor y permite ver su esquema", async () => {
    const usuario = userEvent.setup();
    renderizar(<Servidores />);
    await usuario.click(await screen.findByRole("button", { name: "Explorar" }));
    expect(await screen.findByText("schedule_instagram_post")).toBeInTheDocument();
    await usuario.click(screen.getAllByRole("button", { name: "Ver esquema" })[0]!);
    const modal = await screen.findByRole("dialog", {
      name: /Esquema de «schedule_instagram_post»/,
    });
    expect(modal).toHaveTextContent('"media_url"');
    await usuario.click(within(modal).getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("una herramienta bloqueada por los permisos del servidor se marca como tal", async () => {
    const usuario = userEvent.setup();
    const base = crearFuenteDatosMock(0);
    const fuente: FuenteDatos = {
      ...base,
      servidores: {
        ...base.servidores,
        herramientas: async () => [
          { nombre: "libre", descripcion: "d", permitida: true, esquema: {} },
          { nombre: "bloqueada", descripcion: "d", permitida: false, esquema: {} },
        ],
      },
    };
    renderizar(<Servidores />, fuente);
    await usuario.click((await screen.findAllByRole("button", { name: "Explorar" }))[0]!);
    const filas = await screen.findAllByRole("row");
    const fila = (nombre: string) => filas.find((f) => within(f).queryByText(nombre))!;
    expect(within(fila("bloqueada")).getByText("Bloqueada para los agentes")).toBeInTheDocument();
    expect(within(fila("libre")).queryByText("Bloqueada para los agentes")).toBeNull();
  });

  it("si el servidor no responde se dice (no «sin herramientas») y «Reintentar» vuelve a pedirlas", async () => {
    const usuario = userEvent.setup();
    const base = crearFuenteDatosMock(0);
    let llamadas = 0;
    const fuente: FuenteDatos = {
      ...base,
      servidores: {
        ...base.servidores,
        herramientas: async (id) => {
          llamadas += 1;
          if (llamadas === 1) throw new Error("sin respuesta");
          return base.servidores.herramientas(id);
        },
      },
    };
    renderizar(<Servidores />, fuente);
    await usuario.click((await screen.findAllByRole("button", { name: "Explorar" }))[0]!);
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent(/No se han podido cargar las herramientas/);
    expect(screen.queryByText("Este servidor no anuncia ninguna herramienta.")).toBeNull();
    await usuario.click(within(aviso).getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("schedule_instagram_post")).toBeInTheDocument();
    expect(llamadas).toBe(2);
  });

  it("se pueden abrir las herramientas de varios servidores (cada uno debajo) y cerrar cada una con su botón", async () => {
    const usuario = userEvent.setup();
    renderizar(<Servidores />);
    // The second server is down: after two retries it is online again.
    await usuario.click(await screen.findByRole("button", { name: "Reintentar" }));
    await screen.findByText("Comprobación realizada");
    await usuario.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument(),
    );
    const explorar = screen.getAllByRole("button", { name: "Explorar" });
    await usuario.click(explorar[0]!);
    await usuario.click(explorar[1]!);
    const paneles = await screen.findAllByRole("heading", { level: 2, name: /Herramientas de/ });
    expect(paneles.map((h) => h.textContent)).toEqual([
      "Herramientas de «Instagram RecuperaFit»",
      "Herramientas de «Ejemplo genérico»",
    ]);
    // Closing the first leaves the second open.
    await usuario.click(
      screen.getByRole("button", { name: "Cerrar las herramientas de «Instagram RecuperaFit»" }),
    );
    expect(
      screen.queryByRole("heading", { name: "Herramientas de «Instagram RecuperaFit»" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Herramientas de «Ejemplo genérico»" }),
    ).toBeInTheDocument();
  });

  it("reintentar un servidor caído: al segundo intento vuelve a estar en línea", async () => {
    const usuario = userEvent.setup();
    renderizar(<Servidores />);
    await usuario.click(await screen.findByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Comprobación realizada")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument(),
    );
    expect(screen.getAllByText("En línea")).toHaveLength(2);
  });

  describe("añadir mi servidor (solo el titular)", () => {
    it("quien no es titular no ve el botón", async () => {
      sessionStorage.setItem(
        "jah-sesion-demo",
        JSON.stringify({ ...TITULAR, rol: "user", correo: "yo@ejemplo.com" }),
      );
      renderizar(<Servidores />);
      await screen.findAllByRole("row");
      expect(screen.queryByRole("button", { name: "Añadir mi servidor" })).toBeNull();
    });

    it("el botón corto «+ Añadir servidor» (móvil) abre una ventana para elegir entre el mío y el externo", async () => {
      const usuario = userEvent.setup();
      sessionStorage.setItem("jah-sesion-demo", JSON.stringify(TITULAR));
      renderizar(<Servidores />, await fuenteCon2FA());
      await usuario.click(await screen.findByRole("button", { name: "+ Añadir servidor" }));
      const eleccion = await screen.findByRole("dialog", { name: "¿Qué servidor quieres añadir?" });
      await usuario.click(
        within(eleccion).getByRole("button", { name: "+ Añadir servidor externo" }),
      );
      expect(
        await screen.findByRole("dialog", { name: "Añadir servidor MCP" }),
      ).toBeInTheDocument();
    });

    it("quien no es titular solo ve el botón del servidor externo (sin el corto)", async () => {
      sessionStorage.setItem(
        "jah-sesion-demo",
        JSON.stringify({ ...TITULAR, rol: "user", correo: "yo@ejemplo.com" }),
      );
      renderizar(<Servidores />);
      await screen.findAllByRole("row");
      expect(screen.getByRole("button", { name: "+ Añadir servidor externo" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "+ Añadir servidor" })).toBeNull();
    });

    it("el titular lo añade con la contraseña y el servidor aparece en la lista", async () => {
      const usuario = userEvent.setup();
      sessionStorage.setItem("jah-sesion-demo", JSON.stringify(TITULAR));
      renderizar(<Servidores />, await fuenteCon2FA());
      await usuario.click(await screen.findByRole("button", { name: "Añadir mi servidor" }));
      const modal = await screen.findByRole("dialog", { name: "Añadir mi servidor" });
      await within(modal).findByLabelText("Nombre");
      const enviar = within(modal).getByRole("button", { name: "Añadir mi servidor" });
      expect(enviar).toBeDisabled();
      await usuario.type(within(modal).getByLabelText("Nombre"), "Mi segundo Instagram");
      await usuario.type(
        within(modal).getByLabelText("Dirección de administración"),
        "http://mcp-dos:3001",
      );
      await usuario.type(within(modal).getByLabelText("Token de administración"), "a".repeat(40));
      await usuario.type(
        within(modal).getByLabelText("Confirma con tu contraseña para firmar la declaración"),
        "mi-clave",
      );
      await usuario.click(enviar);
      expect(await screen.findByText("Servidor añadido")).toBeInTheDocument();
      expect(await screen.findByText("Mi segundo Instagram")).toBeInTheDocument();
    });

    it("si el servidor no responde, lo dice con el campo que falló y no cierra la ventana", async () => {
      const usuario = userEvent.setup();
      sessionStorage.setItem("jah-sesion-demo", JSON.stringify(TITULAR));
      renderizar(<Servidores />, await fuenteCon2FA());
      await usuario.click(await screen.findByRole("button", { name: "Añadir mi servidor" }));
      const modal = await screen.findByRole("dialog", { name: "Añadir mi servidor" });
      await usuario.type(await within(modal).findByLabelText("Nombre"), "Caído");
      await usuario.type(
        within(modal).getByLabelText("Dirección de administración"),
        "http://caido:3001",
      );
      await usuario.type(within(modal).getByLabelText("Token de administración"), "a".repeat(40));
      await usuario.type(
        within(modal).getByLabelText("Confirma con tu contraseña para firmar la declaración"),
        "mi-clave",
      );
      await usuario.click(within(modal).getByRole("button", { name: "Añadir mi servidor" }));
      expect(await within(modal).findByRole("alert")).toHaveTextContent(/campo: url/);
      expect(screen.getByRole("dialog", { name: "Añadir mi servidor" })).toBeInTheDocument();
    });
  });

  describe("añadir un servidor externo (declaración de confianza)", () => {
    /** Opens the window and returns its main elements. */
    async function abrir(usuario: ReturnType<typeof userEvent.setup>) {
      renderizar(<Servidores />, await fuenteCon2FA());
      await usuario.click(await screen.findByRole("button", { name: "+ Añadir servidor externo" }));
      const modal = await screen.findByRole("dialog", { name: "Añadir servidor MCP" });
      // The form appears when it is confirmed that the account has 2FA.
      await within(modal).findByLabelText("Nombre");
      return {
        modal,
        aceptar: within(modal).getByRole("button", { name: "Aceptar y añadir" }),
        nombre: within(modal).getByLabelText("Nombre"),
        url: within(modal).getByLabelText("URL del servidor (externo, HTTPS)"),
        token: within(modal).getByLabelText("Token del servidor"),
        casilla: within(modal).getByRole("checkbox"),
        clave: within(modal).getByLabelText(
          "Confirma con tu contraseña para firmar la declaración",
        ),
      };
    }

    it("sin verificación en dos pasos NO deja añadir un servidor externo y enlaza a Mi cuenta", async () => {
      const usuario = userEvent.setup();
      renderizar(<Servidores />);
      await usuario.click(await screen.findByRole("button", { name: "+ Añadir servidor externo" }));
      const modal = await screen.findByRole("dialog", { name: "Añadir servidor MCP" });
      expect(
        await within(modal).findByText(/debes activar antes la verificación en dos pasos/),
      ).toBeVisible();
      expect(within(modal).getByRole("link", { name: /Mi cuenta/ })).toHaveAttribute(
        "href",
        "/settings/account",
      );
      expect(within(modal).queryByLabelText("Nombre")).toBeNull();
      expect(within(modal).queryByRole("button", { name: "Aceptar y añadir" })).toBeNull();
    });

    it("muestra el aviso completo y el botón de aceptar desactivado hasta cumplirlo todo", async () => {
      const usuario = userEvent.setup();
      const f = await abrir(usuario);
      expect(f.modal).toHaveTextContent("no procede de JHesclusa");
      expect(f.modal).toHaveTextContent("Tú eres responsable");
      expect(f.casilla).not.toBeChecked(); // never pre-ticked
      expect(f.aceptar).toBeDisabled();
      await usuario.type(f.url, "https://mcp.otro-ejemplo.org/mcp");
      expect(f.modal).toHaveTextContent("mcp.otro-ejemplo.org"); // the address is shown highlighted
      expect(f.aceptar).toBeDisabled();
      await usuario.click(f.casilla);
      expect(f.aceptar).toBeDisabled(); // password missing
      await usuario.type(f.clave, "mi-contraseña");
      expect(f.aceptar).toBeEnabled();
    });

    it("una dirección sin HTTPS no permite aceptar", async () => {
      const usuario = userEvent.setup();
      const f = await abrir(usuario);
      await usuario.type(f.url, "http://mcp.otro-ejemplo.org");
      await usuario.click(f.casilla);
      await usuario.type(f.clave, "x");
      expect(f.aceptar).toBeDisabled();
    });

    it("con todo correcto guarda el servidor, lo marca como Externo y avisa", async () => {
      const usuario = userEvent.setup();
      const f = await abrir(usuario);
      await usuario.type(f.nombre, "Mi servidor nuevo");
      await usuario.type(f.url, "https://mcp.otro-ejemplo.org/mcp");
      await usuario.type(f.token, "secreto");
      await usuario.click(f.casilla);
      await usuario.type(f.clave, "mi-contraseña");
      await usuario.click(f.aceptar);
      expect(
        await screen.findByText("Declaración registrada y servidor añadido"),
      ).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByText("Mi servidor nuevo")).toBeInTheDocument();
      expect(screen.getByText("/mcp/mi-servidor-nuevo")).toBeInTheDocument();
    });

    it("una dirección de red interna la rechaza el servidor con un mensaje claro", async () => {
      const usuario = userEvent.setup();
      const f = await abrir(usuario);
      await usuario.type(f.nombre, "Interno");
      await usuario.type(f.url, "https://localhost/mcp");
      await usuario.type(f.token, "secreto");
      await usuario.click(f.casilla);
      await usuario.type(f.clave, "mi-contraseña");
      await usuario.click(f.aceptar);
      expect(await within(f.modal).findByRole("alert")).toHaveTextContent(
        "Esa dirección no está permitida",
      );
    });

    it("si falla la reautenticación no se guarda el servidor", async () => {
      const usuario = userEvent.setup();
      const f = await abrir(usuario);
      await usuario.type(f.nombre, "Otro");
      await usuario.type(f.url, "https://mcp.otro-ejemplo.org/mcp");
      await usuario.type(f.token, "secreto");
      await usuario.click(f.casilla);
      await usuario.type(f.clave, "incorrecta");
      await usuario.click(f.aceptar);
      expect(await within(f.modal).findByRole("alert")).toHaveTextContent(
        "No se pudo registrar la declaración",
      );
      expect(screen.getAllByRole("row")).toHaveLength(3); // there are still only 2 servers (+ header)
    });

    it("exige nombre y token antes de guardar", async () => {
      const usuario = userEvent.setup();
      const f = await abrir(usuario);
      await usuario.type(f.url, "https://mcp.otro-ejemplo.org/mcp");
      await usuario.click(f.casilla);
      await usuario.type(f.clave, "x");
      await usuario.click(f.aceptar);
      expect(await within(f.modal).findByRole("alert")).toHaveTextContent(
        "Escribe el nombre y el token",
      );
    });
  });
});

describe("Catálogo", () => {
  it("muestra solo el servidor multiuso, como ejemplo, y no el de Instagram", async () => {
    renderizar(<Catalogo />);
    expect(await screen.findByText("Servidor multiuso")).toBeInTheDocument();
    expect(screen.getByText("Ejemplo · proyecto futuro")).toBeInTheDocument();
    expect(screen.queryByText(/RecuperaFit/)).not.toBeInTheDocument();
  });

  it("configurar: el desplegable ofrece las 6 funciones, resume sus herramientas y exige nombre y función", async () => {
    const usuario = userEvent.setup();
    renderizar(<Catalogo />);
    await usuario.click(await screen.findByRole("button", { name: "Configurar" }));
    const modal = await screen.findByRole("dialog", { name: "Configurar servidor multiuso" });
    const crear = within(modal).getByRole("button", { name: "Crear y configurar" });
    expect(crear).toBeDisabled();
    const lista = within(modal).getByLabelText("Qué hará este servidor");
    expect(
      within(lista)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual([
      "Elige una opción…",
      "Instagram",
      "Webhook saliente",
      "Avisos al móvil",
      "Consulta a una API",
      "Correo saliente",
      "Notas y recordatorios",
    ]);
    // The function's data are asked for later, in the "Modules" tab (not here).
    expect(within(modal).queryByLabelText("Token de Instagram")).not.toBeInTheDocument();
    await usuario.selectOptions(lista, "Instagram");
    expect(modal).toHaveTextContent("schedule_instagram_post, get_scheduled_post_status");
    await usuario.selectOptions(lista, "Notas y recordatorios");
    expect(modal).toHaveTextContent("save_note, list_notes");
    expect(crear).toBeDisabled(); // name missing
    await usuario.type(within(modal).getByLabelText("Nombre del servidor"), "Tienda");
    expect(crear).toBeEnabled();
    await usuario.click(crear);
    expect(await screen.findByText("Servidor creado: rellena ahora sus datos")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Activado")).toBeInTheDocument();
  });
});

describe("Nombre del servidor multiuso", () => {
  it("un nombre repetido se explica junto al campo y la ventana sigue abierta", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    await fuente.catalogo.activar("c-multiuso", "Tienda");
    renderizar(<Catalogo />, fuente);
    await usuario.click(await screen.findByRole("button", { name: "Configurar" }));
    const modal = await screen.findByRole("dialog", { name: "Configurar servidor multiuso" });
    await usuario.selectOptions(
      within(modal).getByLabelText("Qué hará este servidor"),
      "Instagram",
    );
    await usuario.type(within(modal).getByLabelText("Nombre del servidor"), "tienda");
    await usuario.click(within(modal).getByRole("button", { name: "Crear y configurar" }));
    expect(await within(modal).findByText("Ya tienes un servidor con ese nombre.")).toBeVisible();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("Tokens y conexión: tokens de gateway", () => {
  it("sin verificación en dos pasos NO deja crear un token y enlaza a Mi cuenta", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaTokens />);
    await usuario.click(await screen.findByRole("button", { name: "+ Nuevo token" }));
    const modal = await screen.findByRole("dialog", { name: "Nuevo token de gateway" });
    expect(
      await within(modal).findByText(/debes activar antes la verificación en dos pasos/),
    ).toBeVisible();
    expect(within(modal).getByRole("link", { name: /Mi cuenta/ })).toHaveAttribute(
      "href",
      "/settings/account",
    );
    expect(within(modal).queryByLabelText("Nombre del token")).toBeNull();
    expect(within(modal).queryByRole("button", { name: "Crear token" })).toBeNull();
  });

  it("crea un token, lo muestra UNA vez y luego solo queda el registro", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaTokens />, await fuenteCon2FA());
    await usuario.click(await screen.findByRole("button", { name: "+ Nuevo token" }));
    const modal = await screen.findByRole("dialog", { name: "Nuevo token de gateway" });
    const nombre = await within(modal).findByLabelText("Nombre del token");
    await usuario.clear(nombre);
    await usuario.type(nombre, "Mi portátil nuevo");
    await usuario.click(within(modal).getByRole("button", { name: "Crear token" }));
    // The value appears in a window of its own and only there.
    const ventana = await screen.findByRole("dialog", { name: "Token creado" });
    const valor = within(ventana).getByTestId("token-nuevo").textContent ?? "";
    expect(valor).toMatch(/^jah_ejemplo_[0-9a-f]{32}$/);
    expect(within(ventana).getByText(/no se volverá a mostrar/)).toBeInTheDocument();
    // On closing it, the value disappears from the page and only the record remains (name, scope, status).
    await usuario.click(within(ventana).getByRole("button", { name: "Ya lo he copiado" }));
    expect(screen.queryByTestId("token-nuevo")).toBeNull();
    expect(screen.queryByText(valor)).toBeNull();
    expect(screen.getByText("Mi portátil nuevo")).toBeInTheDocument();
  });

  it("al crear un token se elige cuándo caduca (3 meses por defecto, personalizado o nunca) y con cuánta antelación avisar", async () => {
    const usuario = userEvent.setup();
    const fuente = await fuenteCon2FA();
    renderizar(<PaginaTokens />, fuente);
    await usuario.click(await screen.findByRole("button", { name: "+ Nuevo token" }));
    const modal = await screen.findByRole("dialog", { name: "Nuevo token de gateway" });
    const caduca = await within(modal).findByLabelText("Caduca en");
    expect(caduca).toHaveValue("90");
    expect(
      within(caduca)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["30 días", "3 meses", "6 meses", "12 meses", "No caduca", "Personalizado…"]);
    // Custom: it asks for the number of days and does not allow creating with an invalid one.
    await usuario.selectOptions(caduca, "custom");
    const dias = within(modal).getByLabelText("Número de días");
    await usuario.type(dias, "0");
    expect(within(modal).getByRole("alert")).toHaveTextContent(/entre 1 y 3650/);
    expect(within(modal).getByRole("button", { name: "Crear token" })).toBeDisabled();
    await usuario.clear(dias);
    await usuario.type(dias, "45");
    // "Notify me": the advance notice appears (3, 7, 14 or a month).
    await usuario.click(within(modal).getByLabelText("Avísame cuando esté a punto de caducar"));
    const aviso = within(modal).getByLabelText("Antelación del aviso");
    expect(
      within(aviso)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["3 días antes", "7 días antes", "14 días antes", "30 días (un mes) antes"]);
    await usuario.selectOptions(aviso, "14");
    await usuario.click(within(modal).getByRole("button", { name: "Crear token" }));
    const ventana = await screen.findByRole("dialog", { name: "Token creado" });
    await usuario.click(within(ventana).getByRole("button", { name: "Ya lo he copiado" }));
    const creado = (await fuente.tokens.listar()).find(
      (x) => x.nombre !== "Claude Code — portátil" && x.estado === "active",
    );
    expect(creado?.avisoDias).toBe(14);
    const dias45 = Math.round((Date.parse(creado!.caducaEn!) - Date.now()) / 86_400_000);
    expect(dias45).toBe(45);
  });

  it("la ventana del token solo se cierra con la X o con el botón: ni Escape ni un clic fuera lo cierran", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaTokens />, await fuenteCon2FA());
    await usuario.click(await screen.findByRole("button", { name: "+ Nuevo token" }));
    const nuevo = await screen.findByRole("dialog", { name: "Nuevo token de gateway" });
    await usuario.click(within(nuevo).getByRole("button", { name: "Crear token" }));
    const ventana = await screen.findByRole("dialog", { name: "Token creado" });

    await usuario.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Token creado" })).toBeInTheDocument();
    // "Outside" = the dark background surrounding the window.
    await usuario.pointer({ keys: "[MouseLeft]", target: ventana.parentElement as HTMLElement });
    expect(screen.getByRole("dialog", { name: "Token creado" })).toBeInTheDocument();
    expect(screen.getByTestId("token-nuevo")).toBeInTheDocument();

    // The "X" at the top right does close it, and the value disappears.
    await usuario.click(within(ventana).getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog", { name: "Token creado" })).toBeNull();
    expect(screen.queryByTestId("token-nuevo")).toBeNull();
  });

  it("con más de 10 tokens (activos + revocados) la lista se desplaza dentro de su caja; con 10 o menos, no", async () => {
    const fuente = crearFuenteDatosMock(0);
    const base = (await fuente.tokens.listar())[0]!;
    const con = (n: number): FuenteDatos => ({
      ...fuente,
      tokens: {
        ...fuente.tokens,
        listar: async () =>
          Array.from({ length: n }, (_, i) => ({
            ...base,
            id: `tk-${i}`,
            nombre: `Token ${i}`,
            estado: i % 2 ? ("revoked" as const) : ("active" as const),
          })),
      },
    });
    const diez = renderizar(<PaginaTokens />, con(10));
    expect(await diez.findByText("Token 9")).toBeInTheDocument();
    expect(diez.container.querySelector(".table-wrap-scroll")).toBeNull();
    diez.unmount();
    const once = renderizar(<PaginaTokens />, con(11));
    expect(await once.findByText("Token 10")).toBeInTheDocument();
    expect(once.container.querySelector(".table-wrap-scroll")).not.toBeNull();
  });

  it("revocar un token activo lo marca como revocado", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaTokens />);
    await usuario.click(await screen.findByRole("button", { name: /Revocar: Claude Code/ }));
    // Second confirmation: it must be confirmed in the window.
    const ventana = await screen.findByRole("dialog", { name: "Revocar token" });
    await usuario.click(within(ventana).getByRole("button", { name: "Revocar" }));
    expect(await screen.findByText("Token revocado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Revocar: Claude Code/ })).not.toBeInTheDocument();
  });

  it("un token revocado se puede borrar de la lista; uno activo no tiene botón «Borrar»", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaTokens />);
    // Active: only "Revoke", no "Delete".
    await usuario.click(await screen.findByRole("button", { name: /Revocar: Claude Code/ }));
    expect(screen.queryByRole("button", { name: /^Borrar: Claude Code/ })).not.toBeInTheDocument();
    const ventana = await screen.findByRole("dialog", { name: "Revocar token" });
    await usuario.click(within(ventana).getByRole("button", { name: "Revocar" }));
    // Revoked: "Delete" appears; pressing it removes the row.
    await usuario.click(await screen.findByRole("button", { name: /^Borrar: Claude Code/ }));
    expect(await screen.findByText("Token borrado")).toBeInTheDocument();
    expect(screen.queryByText("Claude Code", { selector: "b" })).not.toBeInTheDocument();
  });

  it("«Conectar Claude Code»: se elige el servidor y el comando sale ya relleno con su dirección; se puede copiar", async () => {
    const usuario = userEvent.setup();
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: escribir },
      configurable: true,
    });
    renderizar(<PaginaTokens />);
    {
      await elegirOpcion(usuario, "2. ¿Qué agente usas?", "Claude Code");
    }
    const selector = await screen.findByLabelText("1. ¿A qué servidor quieres conectar tu agente?");
    await waitFor(() => expect(selector).not.toBeDisabled());
    await usuario.click(selector);
    expect(within(screen.getByRole("listbox")).getAllByRole("option").length).toBeGreaterThan(0);
    await usuario.keyboard("{Escape}");
    // Without `<SLUG>` or anything to type except the token: the address is the chosen server's.
    const comando = await screen.findByText(/claude mcp add/);
    expect(comando).toHaveTextContent(/app\.jhesclusa\.com\/mcp\/[a-z0-9-]+ /);
    expect(comando.textContent ?? "").not.toContain("<SLUG>");
    expect(screen.queryByText(/URL del gateway/)).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Copiar comando" }));
    expect(escribir).toHaveBeenCalledWith(
      expect.stringMatching(/claude mcp add --scope user --transport http /),
    );
    expect(await screen.findByText("Comando copiado")).toBeInTheDocument();
  });

  it("el comando nunca pide claves de Anthropic: por defecto el SENCILLO, solo con <TOKEN> y SIN Cloudflare para una persona normal", async () => {
    renderizar(<PaginaTokens />);
    {
      const u = userEvent.setup();
      await elegirOpcion(u, "2. ¿Qué agente usas?", "Claude Code");
    }
    const comando = await screen.findByText(/claude mcp add/);
    expect(comando).toHaveTextContent("Bearer <TOKEN>");
    expect(comando).toHaveTextContent("--scope user");
    expect(comando.textContent ?? "").not.toContain("CF-Access");
    expect(comando.textContent ?? "").not.toContain("read -rs");
    // A normal person does not hear about Cloudflare or Zero Trust.
    expect(
      screen.getByText(/cambia <TOKEN> por el token que acabas de crear y ejecútalo/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Cloudflare|Zero Trust/i)).toBeNull();
    // The simple one warns that the token stays in view.
    expect(screen.getByText(/lleva el token escrito/)).toBeInTheDocument();
    expect(comando.textContent ?? "").not.toMatch(/jhes_|[0-9a-f]{32}/);
    expect(comando.textContent ?? "").not.toMatch(/ANTHROPIC|sk-ant/i);
  });

  it("«Con secretos ocultos»: la terminal pide el token sin mostrarlo y el aviso tranquiliza; la elección se recuerda", async () => {
    const usuario = userEvent.setup();
    const { unmount } = renderizar(<PaginaTokens />);
    {
      await elegirOpcion(usuario, "2. ¿Qué agente usas?", "Claude Code");
    }
    await elegirOpcion(usuario, "Tipo de comando", "Con secretos ocultos");
    const comando = await screen.findByText(/claude mcp add/);
    expect(comando).toHaveTextContent("read -rs JH_TOKEN");
    expect(comando).toHaveTextContent("Bearer $JH_TOKEN");
    expect(comando.textContent ?? "").not.toContain("<TOKEN>");
    expect(screen.getByText(/Te pedirá el token que acabas de crear/)).toBeInTheDocument();
    expect(
      screen.getByText(/no se ve en pantalla \(queda oculto por seguridad/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/lleva el token escrito/)).toBeNull();
    // It is remembered in this browser: on reopening the screen it stays chosen.
    unmount();
    renderizar(<PaginaTokens />);
    await elegirOpcion(usuario, "2. ¿Qué agente usas?", "Claude Code");
    expect(await screen.findByLabelText("Tipo de comando")).toHaveTextContent(
      "Con secretos ocultos",
    );
  });

  it("el selector de sistema operativo cambia la terminal y el comando (PowerShell usa Read-Host)", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaTokens />);
    {
      const u = userEvent.setup();
      await elegirOpcion(u, "2. ¿Qué agente usas?", "Claude Code");
    }
    await usuario.click(await screen.findByLabelText("Sistema operativo"));
    expect(
      within(screen.getByRole("listbox"))
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Linux", "macOS", "Windows (PowerShell)", "Windows (Git Bash o WSL)"]);
    await usuario.keyboard("{Escape}");
    // In the simple one, the command is the same on all systems and one line explains it.
    const sencillo = (await screen.findByText(/claude mcp add/)).textContent;
    expect(
      screen.getByText(/El comando sencillo es igual en todos los sistemas/),
    ).toBeInTheDocument();
    await elegirOpcion(usuario, "Sistema operativo", "macOS");
    expect((await screen.findByText(/claude mcp add/)).textContent).toBe(sencillo);
    await elegirOpcion(usuario, "Tipo de comando", "Con secretos ocultos");
    expect(screen.queryByText(/El comando sencillo es igual en todos los sistemas/)).toBeNull();
    await elegirOpcion(usuario, "Sistema operativo", "Windows (PowerShell)");
    const comando = await screen.findByText(/claude mcp add/);
    expect(comando).toHaveTextContent("Read-Host");
    expect(comando).toHaveTextContent("-AsSecureString");
    expect(comando.textContent ?? "").not.toContain("read -rs");
    expect(screen.getByText(">_ PowerShell")).toBeInTheDocument();
    await elegirOpcion(usuario, "Sistema operativo", "macOS");
    expect(await screen.findByText(/read -rs JH_TOKEN/)).toBeInTheDocument();
  });

  it("el TITULAR sí ve las cabeceras de Cloudflare Access en el comando (mientras el gateway esté detrás de Access), sin explicaciones de Cloudflare", async () => {
    const usuario = userEvent.setup();
    flags.acceso = true;
    sessionStorage.setItem(
      "jah-sesion-demo",
      JSON.stringify({ correo: "titular@ejemplo.com", rol: "owner" }),
    );
    renderizar(<PaginaTokens />);
    {
      const u = userEvent.setup();
      await elegirOpcion(u, "2. ¿Qué agente usas?", "Claude Code");
    }
    const comando = await screen.findByText(/claude mcp add/);
    await waitFor(() => expect(comando).toHaveTextContent('"CF-Access-Client-Id: <CF_CLIENT_ID>"'));
    expect(comando).toHaveTextContent('"CF-Access-Client-Secret: <CF_CLIENT_SECRET>"');
    expect(screen.getByText(/y los otros dos marcadores/)).toBeInTheDocument();
    expect(screen.queryByText(/Zero Trust/)).toBeNull();
    // In the hidden one, the terminal asks for them one by one.
    await elegirOpcion(usuario, "Tipo de comando", "Con secretos ocultos");
    await waitFor(() => expect(comando).toHaveTextContent("read -rs JH_CF_SECRETO"));
    expect(comando).toHaveTextContent('"CF-Access-Client-Id: $JH_CF_ID"');
    expect(screen.getByText(/Te pedirá tus datos de acceso y el token/)).toBeInTheDocument();
  });
});

describe("Preferencias: avisos", () => {
  it("por defecto todo activado; se puede silenciar un tipo, cambiar la antelación y apagar el correo, y se recuerda", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    renderizar(<PaginaPreferencias />, fuente);
    const caida = await screen.findByLabelText("Un servidor no responde");
    await waitFor(() => expect(caida).toBeEnabled());
    expect(caida).toBeChecked();
    // A normal person does not see the owner's notices.
    expect(screen.queryByLabelText(/servicio multiuso/)).toBeNull();
    await usuario.click(caida);
    expect(await screen.findByText("Preferencias de avisos guardadas")).toBeInTheDocument();
    expect(caida).not.toBeChecked();
    // Token expiry: off by default; with a sample server and token they can be enabled.
    const tokIg = screen.getByLabelText(
      "Avisarme cuando el token de Instagram esté a punto de caducar",
    );
    await waitFor(() => expect(tokIg).toBeEnabled());
    expect(tokIg).not.toBeChecked();
    await usuario.click(tokIg);
    await waitFor(() => expect(tokIg).toBeChecked());
    // Server-down email: a switch (not a checkbox); turning it off removes the server dropdown.
    const correo = screen.getByRole("switch", {
      name: /Enviarme un correo si uno de mis servidores/,
    });
    expect(correo).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("selector-servidores-caida")).toBeInTheDocument();
    await usuario.click(correo);
    await waitFor(() => expect(correo).toHaveAttribute("aria-checked", "false"));
    expect(screen.queryByTestId("selector-servidores-caida")).toBeNull();
    // Email if a publication fails: a switch (without daily summary), on by default.
    const fallo = screen.getByRole("switch", {
      name: "Cuando falla una publicación o un envío, avisarme por correo",
    });
    expect(fallo).toHaveAttribute("aria-checked", "true");
    await usuario.click(fallo);
    await waitFor(() => expect(fallo).toHaveAttribute("aria-checked", "false"));
    expect((await fuente.ajustes.obtener()).avisos).toEqual({
      silenciados: ["server_offline"],
      alertasToken: { instagram: true, gateway: false },
      correoServidorCaido: false,
      correoServidorCaidoServidores: null,
      correoFalloPublicacion: "off",
    });
  });

  it("correo de servidor caído: el desplegable viene con «Todos mis servidores» y deja elegir solo algunos (al menos uno)", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    render(
      <Proveedores>
        <ProveedorDatos fuente={fuente}>
          <ProveedorSesion>
            <AjustesAvisos />
          </ProveedorSesion>
        </ProveedorDatos>
      </Proveedores>,
    );
    const panelSel = await screen.findByTestId("selector-servidores-caida");
    const boton = within(panelSel).getByRole("button", { name: /Todos mis servidores/ });
    expect(boton).toHaveAttribute("aria-expanded", "false");
    await usuario.click(boton);
    const todos = within(panelSel).getByRole("checkbox", { name: "Todos mis servidores" });
    expect(todos).toBeChecked();
    const casillas = within(panelSel)
      .getAllByRole("checkbox")
      .filter((c) => c !== todos);
    expect(casillas.length).toBeGreaterThanOrEqual(2);
    casillas.forEach((c) => expect(c).toBeChecked());
    // Removing one: it becomes a specific list.
    await usuario.click(casillas[0]!);
    await waitFor(async () =>
      expect((await fuente.ajustes.obtener()).avisos.correoServidorCaidoServidores).toHaveLength(
        casillas.length - 1,
      ),
    );
    expect(todos).not.toBeChecked();
    expect(within(panelSel).getByRole("button", { name: /de \d+ servidores/ })).toBeInTheDocument();
    // Removing all but one and then the last: not allowed (always at least one).
    for (const c of casillas.slice(1, -1)) await usuario.click(c);
    const ultima = casillas.at(-1)!;
    await waitFor(() => expect(ultima).toBeChecked());
    await usuario.click(ultima);
    expect(await within(panelSel).findByText(/al menos un servidor/)).toBeInTheDocument();
    expect(ultima).toBeChecked();
    // "All" returns to the default value.
    await usuario.click(todos);
    await waitFor(async () =>
      expect((await fuente.ajustes.obtener()).avisos.correoServidorCaidoServidores).toBeNull(),
    );
  });

  it("sin servidor ni token de gateway, las casillas de caducidad aparecen DESHABILITADAS y lo explican", async () => {
    const base = crearFuenteDatosMock(0);
    const vacia = {
      ...base,
      servidores: { ...base.servidores, listar: async () => [] },
      tokens: { ...base.tokens, listar: async () => [] },
    } as typeof base;
    renderizar(<PaginaPreferencias />, vacia);
    const ig = await screen.findByLabelText(
      "Avisarme cuando el token de Instagram esté a punto de caducar",
    );
    const gw = screen.getByLabelText("Avisarme cuando un token de gateway esté a punto de caducar");
    await waitFor(() => expect(screen.getByLabelText("Un servidor no responde")).toBeEnabled());
    expect(ig).toBeDisabled();
    expect(gw).toBeDisabled();
    expect(ig).not.toBeChecked();
    expect(screen.getByText(/Aún no tienes ningún servidor con Instagram/)).toBeInTheDocument();
    expect(screen.getByText(/Aún no tienes ningún token de gateway/)).toBeInTheDocument();
  });

  it("el TITULAR sí ve los avisos del servicio multiuso", async () => {
    sessionStorage.setItem(
      "jah-sesion-demo",
      JSON.stringify({ correo: "titular@ejemplo.com", rol: "owner" }),
    );
    renderizar(<PaginaPreferencias />);
    expect(
      await screen.findByLabelText(/Toca rotar el token de administración del servicio multiuso/),
    ).toBeInTheDocument();
  });
});

describe("Preferencias: fecha y hora", () => {
  it("se elige zona y formato, se guardan y se aplican a toda la pantalla", async () => {
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    renderizar(<PaginaPreferencias />, fuente);
    const zona = await screen.findByLabelText("Zona horaria");
    await waitFor(() => expect(zona).toBeEnabled());
    expect(zona).toHaveValue("Europe/Madrid");
    const formato = screen.getByLabelText("Formato de hora");
    expect(formato).toHaveValue("auto");
    await usuario.selectOptions(formato, "12h");
    await waitFor(async () =>
      expect((await fuente.ajustes.obtener()).pantalla.formatoHora).toBe("12h"),
    );
    await usuario.selectOptions(screen.getByLabelText("Zona horaria"), "UTC");
    await waitFor(async () =>
      expect((await fuente.ajustes.obtener()).pantalla.zonaHoraria).toBe("UTC"),
    );
    expect(zonaActual()).toBe("UTC");
    expect(formatoHoraActual()).toBe("12h");
    fijarPreferenciasHora("Europe/Madrid", "auto");
  });
});

describe("Preferencias: papelera", () => {
  it("por defecto 30 días; se puede cambiar a 90 y solo ofrece los plazos aprobados (sin «nunca»)", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaPreferencias />);
    const selector = await screen.findByLabelText("Eliminar de la papelera a los");
    await waitFor(() => expect(selector).toHaveValue("30"));
    const opciones = within(selector)
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(opciones).toEqual(["7 días", "14 días", "30 días", "60 días", "90 días"]);
    await usuario.selectOptions(selector, "90");
    expect(await screen.findByText("Plazo de la papelera guardado")).toBeInTheDocument();
    expect(selector).toHaveValue("90");
  });
});
