// Buzón de avisos (BE-9, ADR-032): presentación, avisos de la demo, y la campana con su panel (incluido el tiempo real).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CampanaAvisos } from "@/componentes/avisos/CampanaAvisos";
import { ProveedorAvisos } from "@/componentes/avisos/ProveedorAvisos";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteAvisos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { crearFuenteAvisosMock } from "@/datos/mock/avisos";
import type { AvisoBuzon, EventoAvisos } from "@/datos/tipos";
import { derivarAvisos, ordenarAvisos, presentar } from "@/lib/avisos";
import { ABRIR_AVISOS } from "@/componentes/servidores/AlertaServidorCaido";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/inbox",
}));

const sinNada = { dosFactores: null, bandeja: null, secciones: null };

describe("avisos de la demo: qué condiciones generan un aviso (lógica pura)", () => {
  it("lo que aún no se sabe no genera avisos", () => {
    expect(derivarAvisos(sinNada)).toEqual([]);
  });

  it("2FA sin activar avisa una sola vez; con 2FA no avisa", () => {
    expect(derivarAvisos({ ...sinNada, dosFactores: false }).map((a) => a.clave)).toEqual([
      "dos_factores",
    ]);
    expect(derivarAvisos({ ...sinNada, dosFactores: true })).toEqual([]);
  });

  it("token: a 9 días avisa (ámbar), a 3 o menos es crítico, caducado lo dice claro y con 40 días no avisa", () => {
    const con = (dias: number | null, sinFecha = false) =>
      derivarAvisos({ ...sinNada, bandeja: { tokenCaducaEnDias: dias, tokenSinFecha: sinFecha } });
    expect(con(9)[0]).toMatchObject({
      clave: "token_caducidad",
      severidad: "warn",
      datos: { days: 9 },
    });
    expect(con(3)[0]?.severidad).toBe("critical");
    expect(con(0)[0]).toMatchObject({ severidad: "critical", datos: { days: 0 } });
    expect(con(40)).toEqual([]);
    expect(con(null, true).map((a) => a.clave)).toEqual(["token_sin_fecha"]);
  });

  it("un servidor sin conexión genera un aviso por servidor", () => {
    const servidor = (id: string, estado: "online" | "offline") => ({
      id,
      nombre: `S${id}`,
      slug: id,
      origen: "platform" as const,
      tipo: "approval-queue" as const,
      estado,
      pendientes: null,
    });
    const avisos = derivarAvisos({
      ...sinNada,
      secciones: [
        {
          categoria: "social",
          pendientes: null,
          servidores: [servidor("1", "online"), servidor("2", "offline")],
        },
      ],
    });
    expect(avisos.map((a) => a.clave)).toEqual(["servidor_offline:2"]);
  });
});

describe("presentar: del tipo del aviso al texto y la acción", () => {
  it("cada tipo tiene su texto, sus variables y, si procede, su acción", () => {
    expect(presentar({ tipo: "two_factor_missing", datos: {} })).toMatchObject({
      texto: "rec2fa",
      accion: { ruta: "/settings/account" },
    });
    expect(presentar({ tipo: "instagram_token_expiring", datos: { days: 9 } })).toMatchObject({
      texto: "tokenAlertN",
      variables: { n: 9 },
    });
    expect(presentar({ tipo: "instagram_token_expiring", datos: { days: 0 } }).texto).toBe(
      "tokenExpired",
    );
    expect(presentar({ tipo: "instagram_token_no_date", datos: {} }).texto).toBe("tokenNoDate");
    expect(
      presentar({ tipo: "server_offline", datos: { server_id: "x1", server_name: "Mi MCP" } }),
    ).toMatchObject({
      texto: "avServerOffline",
      variables: { nombre: "Mi MCP" },
      accion: { ruta: "/servers/x1" },
    });
  });

  it("token de administración del MCP: tres tipos, tres textos", () => {
    expect(presentar({ tipo: "mcp_admin_token_old", datos: { days: 33 } })).toMatchObject({
      texto: "avMcpTokenOld",
      variables: { n: 33 },
    });
    expect(presentar({ tipo: "mcp_admin_token_no_date", datos: {} }).texto).toBe(
      "avMcpTokenNoDate",
    );
    expect(presentar({ tipo: "mcp_rotation_unfinished", datos: {} }).texto).toBe("avMcpRotation");
    expect(presentar({ tipo: "inactivity_unnotified", datos: { count: 3 } })).toMatchObject({
      texto: "avInactivityUnnotified",
      variables: { n: 3 },
    });
  });
});

/** Fuente de ejemplo con el token lejos de caducar y sin servidores caídos, para controlar qué avisos hay. */
function fuenteLimpia(dosFactores: boolean) {
  const base = crearFuenteDatosMock(0);
  const f = {
    ...base,
    cuenta: {
      ...base.cuenta,
      obtener: async () => ({ ...(await base.cuenta.obtener()), dosFactores }),
    },
    servidores: { ...base.servidores, secciones: async () => [] },
    bandeja: {
      ...base.bandeja,
      avisos: async () => ({ tokenCaducaEnDias: 40, tokenSinFecha: false }),
    },
  } as FuenteDatos;
  f.avisos = crearFuenteAvisosMock(() => f, 0);
  return f;
}

describe("fuente de avisos de ejemplo", () => {
  it("lista, marca vistos, descarta y olvida lo resuelto", async () => {
    let dosFactores = false;
    const base = fuenteLimpia(false);
    const f: FuenteDatos = {
      ...base,
      cuenta: {
        ...base.cuenta,
        obtener: async () => ({ ...(await base.cuenta.obtener()), dosFactores }),
      },
    };
    f.avisos = crearFuenteAvisosMock(() => f, 0);
    const [a] = await f.avisos.listar();
    expect(a).toMatchObject({ clave: "dos_factores", tipo: "two_factor_missing", visto: false });
    await f.avisos.marcarVistos();
    expect((await f.avisos.listar())[0]?.visto).toBe(true);
    // Se resuelve sola…
    dosFactores = true;
    expect(await f.avisos.listar()).toEqual([]);
    // …y si vuelve, avisa como nuevo (sin ver).
    dosFactores = false;
    expect((await f.avisos.listar())[0]?.visto).toBe(false);
    // Descartar lo oculta mientras la condición siga igual.
    await f.avisos.descartar("dos_factores");
    expect(await f.avisos.listar()).toEqual([]);
  });
});

function renderizar(f: FuenteDatos) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={f}>
        <ProveedorAvisos>
          <CampanaAvisos />
        </ProveedorAvisos>
      </ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => localStorage.clear());

describe("campana de avisos", () => {
  it("el botón dice cuántos avisos hay sin leer; al abrirlo se marcan como vistos", async () => {
    renderizar(fuenteLimpia(false));
    const campana = await screen.findByRole("button", { name: "Avisos, 1 sin leer" });
    expect(campana).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(campana);
    const panel = await screen.findByRole("region", { name: "Avisos" });
    expect(within(panel).getByText(/verificación en dos pasos/)).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "Activar ahora" })).toHaveAttribute(
      "href",
      "/settings/account",
    );
    // Visto: el nombre del botón ya no habla de «sin leer» y el aviso sigue en la lista.
    expect(screen.getByRole("button", { name: "Avisos" })).toHaveAttribute("aria-expanded", "true");
    expect(within(panel).getByText(/verificación en dos pasos/)).toBeInTheDocument();
  });

  it("descartar quita el aviso y no vuelve al volver a montar la campana", async () => {
    const f = fuenteLimpia(false);
    const primera = renderizar(f);
    await userEvent.click(await screen.findByRole("button", { name: /Avisos/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Descartar" }));
    expect(screen.getByText(/No tienes avisos/)).toBeInTheDocument();
    primera.unmount();
    renderizar(f);
    await userEvent.click(await screen.findByRole("button", { name: "Avisos" }));
    expect(screen.getByText(/No tienes avisos/)).toBeInTheDocument();
  });

  it("sin condiciones, la campana no tiene número y el panel dice que todo está en orden", async () => {
    renderizar(fuenteLimpia(true));
    await userEvent.click(await screen.findByRole("button", { name: "Avisos" }));
    expect(await screen.findByText(/No tienes avisos/)).toBeInTheDocument();
  });

  it("Escape cierra el panel y devuelve el foco a la campana", async () => {
    renderizar(fuenteLimpia(true));
    const campana = await screen.findByRole("button", { name: "Avisos" });
    await userEvent.click(campana);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Avisos" })).toBeNull();
    expect(campana).toHaveFocus();
  });
});

describe("campana de avisos en tiempo real", () => {
  /** Fuente cuyo buzón está vacío y que deja «empujar» eventos como si llegaran por el canal del servidor. */
  function fuenteConCanal() {
    let oyente: ((e: EventoAvisos) => void) | null = null;
    const base = crearFuenteDatosMock(0);
    const marcarVistos = vi.fn(async () => undefined);
    const descartar = vi.fn(async () => undefined);
    const avisos: FuenteAvisos = {
      listar: async () => [],
      marcarVistos,
      descartar,
      suscribir: (o) => {
        oyente = o;
        return () => {
          oyente = null;
        };
      },
    };
    const aviso = (extra: Partial<AvisoBuzon> = {}): AvisoBuzon => ({
      id: "n1",
      clave: "dos_factores",
      tipo: "two_factor_missing",
      severidad: "warn",
      datos: {},
      visto: false,
      ...extra,
    });
    return {
      f: { ...base, avisos } as FuenteDatos,
      empujar: (e: EventoAvisos) => act(() => oyente?.(e)),
      aviso,
      marcarVistos,
      descartar,
    };
  }

  it("un aviso que llega, cambia o se resuelve se refleja al instante", async () => {
    const { f, empujar, aviso } = fuenteConCanal();
    renderizar(f);
    await screen.findByRole("button", { name: "Avisos" });
    await empujar({ tipo: "creado", aviso: aviso() });
    expect(screen.getByRole("button", { name: "Avisos, 1 sin leer" })).toBeInTheDocument();
    await empujar({
      tipo: "creado",
      aviso: aviso({
        id: "n2",
        clave: "token_caducidad",
        tipo: "instagram_token_expiring",
        datos: { days: 9 },
      }),
    });
    expect(screen.getByRole("button", { name: "Avisos, 2 sin leer" })).toBeInTheDocument();
    // Empeora: el mismo aviso cambia de gravedad.
    await empujar({
      tipo: "actualizado",
      aviso: aviso({
        id: "n2",
        clave: "token_caducidad",
        tipo: "instagram_token_expiring",
        severidad: "critical",
        datos: { days: 2 },
      }),
    });
    await userEvent.click(screen.getByRole("button", { name: /Avisos/ }));
    const panel = await screen.findByRole("region", { name: "Avisos" });
    expect(within(panel).getAllByRole("listitem")[0]).toHaveClass("critical");
    // Se resuelve.
    await empujar({ tipo: "resuelto", id: "n1" });
    expect(within(panel).getAllByRole("listitem")).toHaveLength(1);
  });

  it("abrir el buzón avisa al servidor (visto) y descartar también", async () => {
    const { f, empujar, aviso, marcarVistos, descartar } = fuenteConCanal();
    renderizar(f);
    await screen.findByRole("button", { name: "Avisos" });
    await empujar({ tipo: "creado", aviso: aviso() });
    await userEvent.click(screen.getByRole("button", { name: /Avisos/ }));
    expect(marcarVistos).toHaveBeenCalledTimes(1);
    await userEvent.click(await screen.findByRole("button", { name: "Descartar" }));
    expect(descartar).toHaveBeenCalledWith("n1");
  });
});

describe("servidor caído en el buzón: prioridad, orden de llegada y hora de la caída", () => {
  const aviso = (
    id: string,
    tipo: AvisoBuzon["tipo"],
    sev: AvisoBuzon["severidad"],
    since?: string,
  ) =>
    ({
      id,
      clave: id,
      tipo,
      severidad: sev,
      visto: false,
      datos: { server_id: id, server_name: `S-${id}`, ...(since ? { since } : {}) },
    }) as AvisoBuzon;
  const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

  it("los servidores caídos van arriba, aunque haya algo crítico, y el último en caer va primero", () => {
    const l = ordenarAvisos([
      aviso("token", "instagram_token_expiring", "critical"),
      aviso("a", "server_offline", "warn", hace(50)),
      aviso("2fa", "two_factor_missing", "warn"),
      aviso("b", "server_offline", "warn", hace(5)),
    ]);
    expect(l.map((a) => a.id)).toEqual(["b", "a", "token", "2fa"]);
  });

  it("presenta «desde cuándo» y «cuánto lleva» cuando se conocen", () => {
    const a = aviso("a", "server_offline", "warn", hace(12));
    expect(presentar(a, { desde: "hoy 10:00", tiempo: "12 min" })).toMatchObject({
      texto: "avServerOfflineDesde",
      variables: { desde: "hoy 10:00", tiempo: "12 min" },
    });
    expect(presentar(a).texto).toBe("avServerOffline");
  });

  it("el botón «¿Qué hacer?» abre la campana con el aviso de ESE servidor el primero, con la hora y el tiempo", async () => {
    const f = crearFuenteDatosMock(0);
    f.avisos = {
      ...crearFuenteAvisosMock(() => f, 0),
      listar: async () => [
        aviso("a", "server_offline", "warn", hace(50)),
        aviso("b", "server_offline", "warn", hace(5)),
      ],
    };
    renderizar(f);
    await screen.findByRole("button", { name: /Avisos/ });
    act(() => {
      window.dispatchEvent(new CustomEvent(ABRIR_AVISOS, { detail: { servidorId: "a" } }));
    });
    const panel = await screen.findByRole("region", { name: "Avisos" });
    const items = within(panel).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("S-a");
    expect(items[0]).toHaveTextContent(/caído desde el .* \(lleva 50 min\)/);
    expect(items[1]).toHaveTextContent(/lleva 5 min/);
  });
});

describe("servidor caído en el buzón: qué dice del correo según la preferencia", () => {
  async function abrirConPreferencia(correo: boolean) {
    const f = crearFuenteDatosMock(0);
    f.avisos = {
      ...crearFuenteAvisosMock(() => f, 0),
      listar: async () => [
        {
          id: "a",
          clave: "a",
          tipo: "server_offline",
          severidad: "warn",
          visto: false,
          datos: {
            server_id: "a",
            server_name: "S-a",
            since: new Date(Date.now() - 600_000).toISOString(),
          },
        } as AvisoBuzon,
      ],
    };
    await f.ajustes.guardar({ avisos: { correoServidorCaido: correo } });
    renderizar(f);
    await userEvent.click(await screen.findByRole("button", { name: /Avisos/ }));
    return await screen.findByTestId("aviso-caida-correo");
  }

  it("con el aviso por correo activado: se te enviará un correo con las acciones y enlace a cambiarlo", async () => {
    const p = await abrirConPreferencia(true);
    expect(p).toHaveTextContent("se te enviará un correo con las acciones a tener en cuenta");
    expect(within(p).getByRole("link")).toHaveAttribute(
      "href",
      "/settings/preferences#aviso-correo-caida",
    );
  });

  it("con el aviso desactivado: dice que primero hay que activarlo, con enlace directo a esa casilla", async () => {
    const p = await abrirConPreferencia(false);
    expect(p).toHaveTextContent("activa primero los avisos por correo");
    expect(within(p).getByRole("link", { name: /Activar el aviso por correo/ })).toHaveAttribute(
      "href",
      "/settings/preferences#aviso-correo-caida",
    );
  });
});

describe("servidor caído en el buzón: solo de los servidores elegidos", () => {
  it("si el servidor no está entre los elegidos, dice que no se le enviará correo y enlaza a elegir", async () => {
    const f = crearFuenteDatosMock(0);
    f.avisos = {
      ...crearFuenteAvisosMock(() => f, 0),
      listar: async () =>
        [
          {
            id: "a",
            clave: "a",
            tipo: "server_offline",
            severidad: "warn",
            visto: false,
            datos: { server_id: "a", server_name: "S-a" },
          },
        ] as AvisoBuzon[],
    };
    await f.ajustes.guardar({
      avisos: { correoServidorCaido: true, correoServidorCaidoServidores: ["otro"] },
    });
    renderizar(f);
    await userEvent.click(await screen.findByRole("button", { name: /Avisos/ }));
    const p = await screen.findByTestId("aviso-caida-correo");
    expect(p).toHaveTextContent("no se te enviará correo de este servidor");
    expect(within(p).getByRole("link", { name: /Elegir servidores/ })).toHaveAttribute(
      "href",
      "/settings/preferences#aviso-correo-caida",
    );
  });
});
