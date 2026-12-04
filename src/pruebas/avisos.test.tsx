// Buzón de avisos (BE-9, ADR-032): la lógica pura y la campana con su panel.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CampanaAvisos } from "@/componentes/avisos/CampanaAvisos";
import { ProveedorAvisos } from "@/componentes/avisos/ProveedorAvisos";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorBandeja } from "@/componentes/panel/ProveedorBandeja";
import { ProveedorSecciones } from "@/componentes/panel/ProveedorSecciones";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { contarSinVer, derivarAvisos, podarEstado, visibles, type OrigenAviso } from "@/lib/avisos";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/inbox",
}));

const sinNada = { dosFactores: null, bandeja: null, secciones: null };

describe("avisos: qué condiciones generan un aviso (lógica pura)", () => {
  it("lo que aún no se sabe no genera avisos", () => {
    expect(derivarAvisos(sinNada)).toEqual([]);
  });

  it("2FA sin activar avisa una sola vez, con su acción; con 2FA no avisa", () => {
    const sin = derivarAvisos({ ...sinNada, dosFactores: false });
    expect(sin.map((a) => a.clave)).toEqual(["dos_factores"]);
    expect(sin[0]?.accion?.ruta).toBe("/settings/account");
    expect(derivarAvisos({ ...sinNada, dosFactores: true })).toEqual([]);
  });

  it("token: a 9 días avisa (ámbar), a 3 o menos es crítico, caducado lo dice claro y con 40 días no avisa", () => {
    const con = (dias: number | null, sinFecha = false) =>
      derivarAvisos({
        ...sinNada,
        bandeja: { tokenCaducaEnDias: dias, tokenSinFecha: sinFecha },
      });
    expect(con(9)[0]).toMatchObject({
      clave: "token_caducidad",
      severidad: "warn",
      texto: "tokenAlertN",
    });
    expect(con(3)[0]?.severidad).toBe("critical");
    expect(con(0)[0]).toMatchObject({ severidad: "critical", texto: "tokenExpired" });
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

describe("avisos: visto, descartado y resuelto", () => {
  const activos = derivarAvisos({ ...sinNada, dosFactores: false });

  it("cuenta solo los que no están vistos ni descartados", () => {
    expect(contarSinVer(activos, { vistos: [], descartados: [] })).toBe(1);
    expect(contarSinVer(activos, { vistos: ["dos_factores"], descartados: [] })).toBe(0);
    expect(visibles(activos, { vistos: [], descartados: ["dos_factores"] })).toEqual([]);
  });

  it("al resolverse una condición (y haber consultado su origen) se olvida lo recordado; si no se consultó, no", () => {
    const estado = { vistos: ["dos_factores"], descartados: ["dos_factores"] };
    const consultado = new Set<OrigenAviso>(["cuenta"]);
    expect(podarEstado(estado, [], consultado)).toEqual({ vistos: [], descartados: [] });
    expect(podarEstado(estado, [], new Set())).toEqual(estado);
    expect(podarEstado(estado, activos, consultado)).toEqual(estado);
  });
});

function renderizar(f: FuenteDatos) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={f}>
        <ProveedorSecciones>
          <ProveedorBandeja>
            <ProveedorAvisos>
              <CampanaAvisos />
            </ProveedorAvisos>
          </ProveedorBandeja>
        </ProveedorSecciones>
      </ProveedorDatos>
    </Proveedores>,
  );
}

/** Fuente de ejemplo con el token lejos de caducar y sin servidores caídos, para controlar qué avisos hay. */
function fuenteLimpia(dosFactores: boolean) {
  const base = crearFuenteDatosMock(0);
  return {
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
    expect(JSON.parse(localStorage.getItem("jah-avisos") ?? "{}").vistos).toContain("dos_factores");
  });

  it("descartar quita el aviso y no vuelve a aparecer al recargar", async () => {
    const primera = renderizar(fuenteLimpia(false));
    await userEvent.click(await screen.findByRole("button", { name: /Avisos/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Descartar" }));
    expect(screen.getByText(/No tienes avisos/)).toBeInTheDocument();
    primera.unmount();
    renderizar(fuenteLimpia(false));
    await userEvent.click(await screen.findByRole("button", { name: "Avisos" }));
    expect(screen.getByText(/No tienes avisos/)).toBeInTheDocument();
  });

  it("sin condiciones, la campana no tiene número y el panel dice que todo está en orden", async () => {
    renderizar(fuenteLimpia(true));
    const campana = await screen.findByRole("button", { name: "Avisos" });
    await waitFor(() => expect(campana).toBeEnabled());
    await userEvent.click(campana);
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
