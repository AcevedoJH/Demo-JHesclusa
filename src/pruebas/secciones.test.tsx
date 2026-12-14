// Secciones del menú y selector de servidor (BE-8, ADR-029 y ADR-030).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { menuGeneralPara, esGrupo } from "@/componentes/estructura/navegacion";
import { Bandeja } from "@/componentes/panel/Bandeja";
import { ProveedorBandeja } from "@/componentes/panel/ProveedorBandeja";
import { ProveedorSecciones } from "@/componentes/panel/ProveedorSecciones";
import { SelectorServidor } from "@/componentes/panel/SelectorServidor";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import type { SeccionServidores } from "@/datos/tipos";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/inbox",
}));

const servidor = (id: string, nombre: string, pendientes: number | null, estado = "online") => ({
  id,
  nombre,
  slug: id,
  origen: "platform" as const,
  tipo: "approval-queue" as const,
  estado: estado as "online" | "offline",
  pendientes,
});

/** Fuente de ejemplo cuyas secciones son las que se indican, y que anota a qué servidor se pide la bandeja. */
function fuenteCon(secciones: SeccionServidores[]) {
  const base = crearFuenteDatosMock(0);
  const elegidos: string[] = [];
  const f: FuenteDatos = {
    ...base,
    servidores: { ...base.servidores, secciones: async () => secciones },
    bandeja: {
      ...base.bandeja,
      usarServidor: (id) => {
        elegidos.push(id);
      },
    },
  };
  return { f, elegidos };
}

function renderizar(f: FuenteDatos, pantalla = <SelectorServidor categoria="social" />) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={f}>
        <ProveedorSecciones>
          <ProveedorBandeja>{pantalla}</ProveedorBandeja>
        </ProveedorSecciones>
      </ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => localStorage.clear());

describe("menú por secciones", () => {
  const rutas = (c: Parameters<typeof menuGeneralPara>[0]) =>
    menuGeneralPara(c).map((e) => (esGrupo(e) ? e.id : e.ruta));

  it("sin secciones cargadas se ve el menú de siempre", () => {
    expect(rutas(null)).toContain("/inbox");
  });

  it("«Redes sociales» solo está si hay un servidor conectado de esa categoría", () => {
    expect(rutas(["social"])).toContain("/inbox");
    expect(rutas([])).not.toContain("/inbox");
    expect(rutas(["correo"])).not.toContain("/inbox");
  });

  it("cada otra categoría con servidores añade su sección justo detrás de «Redes sociales», en orden", () => {
    const r = rutas(["social", "correo", "otros"]);
    expect(r.slice(0, 3)).toEqual(["/inbox", "/section/correo", "/section/otros"]);
    // Lo demás del menú (historial, servidores, ajustes…) sigue igual.
    expect(r).toContain("/history");
  });
});

describe("selector de servidor", () => {
  it("con un solo servidor muestra su nombre como título fijo, sin desplegable", async () => {
    renderizar(
      fuenteCon([
        { categoria: "social", pendientes: 2, servidores: [servidor("a", "Instagram A", 2)] },
      ]).f,
    );
    expect(await screen.findByText("Instagram A")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("con varios muestra un desplegable con los pendientes de cada uno y la primera vez entra en el primero", async () => {
    const { f, elegidos } = fuenteCon([
      {
        categoria: "social",
        pendientes: 3,
        servidores: [servidor("a", "Instagram A", 2), servidor("b", "Instagram B", 1, "offline")],
      },
    ]);
    renderizar(f);
    const selector = await screen.findByRole("combobox", { name: "Servidor" });
    expect(selector).toHaveValue("a");
    expect(screen.getByRole("option", { name: "Instagram A (2 pendientes)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Instagram B · sin conexión" })).toBeInTheDocument();
    await waitFor(() => expect(elegidos.at(-1)).toBe("a"));
  });

  it("al elegir otro servidor se recuerda y la bandeja pasa a pedir ese servidor", async () => {
    const { f, elegidos } = fuenteCon([
      {
        categoria: "social",
        pendientes: 3,
        servidores: [servidor("a", "Instagram A", 2), servidor("b", "Instagram B", 1)],
      },
    ]);
    renderizar(f);
    await userEvent.selectOptions(await screen.findByRole("combobox"), "b");
    expect(localStorage.getItem("jah-servidor-social")).toBe("b");
    await waitFor(() => expect(elegidos.at(-1)).toBe("b"));
  });

  it("si el servidor recordado ya no existe se vuelve al primero", async () => {
    localStorage.setItem("jah-servidor-social", "borrado");
    renderizar(
      fuenteCon([
        {
          categoria: "social",
          pendientes: 3,
          servidores: [servidor("a", "Instagram A", 2), servidor("b", "Instagram B", 1)],
        },
      ]).f,
    );
    expect(await screen.findByRole("combobox")).toHaveValue("a");
  });

  it("sin ningún servidor conectado explica por qué y enlaza a «Mis servidores MCP»", async () => {
    renderizar(fuenteCon([]).f);
    expect(await screen.findByTestId("selector-vacio")).toHaveTextContent(
      "No tienes ningún servidor conectado",
    );
    expect(screen.getByRole("link", { name: "Ver mis servidores MCP" })).toHaveAttribute(
      "href",
      "/servers",
    );
  });

  it("la bandeja muestra el selector arriba del todo", async () => {
    renderizar(
      fuenteCon([
        {
          categoria: "social",
          pendientes: 3,
          servidores: [servidor("a", "Instagram A", 2), servidor("b", "Instagram B", 1)],
        },
      ]).f,
      <Bandeja />,
    );
    expect(await screen.findByRole("combobox", { name: "Servidor" })).toBeInTheDocument();
  });
});
