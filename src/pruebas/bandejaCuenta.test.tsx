// Bandeja en la cuenta (punto 8): pestaña inicial, orden y «recordar el último servidor».
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { Bandeja } from "@/componentes/panel/Bandeja";
import { ProveedorBandeja } from "@/componentes/panel/ProveedorBandeja";
import { ProveedorSecciones } from "@/componentes/panel/ProveedorSecciones";
import { AjustesBandeja } from "@/componentes/servidores/AjustesBandeja";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import type { SeccionServidores } from "@/datos/tipos";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/inbox",
}));

const servidor = (id: string, nombre: string) => ({
  id,
  nombre,
  slug: id,
  origen: "platform" as const,
  tipo: "approval-queue" as const,
  estado: "online" as const,
  pendientes: 1,
});
const DOS: SeccionServidores[] = [
  { categoria: "social", pendientes: 2, servidores: [servidor("a", "Uno"), servidor("b", "Dos")] },
];

function renderizar(fuente: FuenteDatos, pantalla: React.ReactNode) {
  render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorSecciones>
          <ProveedorBandeja>{pantalla}</ProveedorBandeja>
        </ProveedorSecciones>
      </ProveedorDatos>
    </Proveedores>,
  );
}
function fuenteConDos() {
  const base = crearFuenteDatosMock(0);
  return { ...base, servidores: { ...base.servidores, secciones: async () => DOS } };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem(
    "jah-sesion-demo",
    JSON.stringify({ correo: "titular@ejemplo.com", rol: "owner" }),
  );
});

describe("Bandeja en la cuenta", () => {
  it("la bandeja se abre en la pestaña elegida en la cuenta", async () => {
    const f = fuenteConDos();
    await f.ajustes.guardar({ bandeja: { pestanaInicial: "all" } });
    renderizar(f, <Bandeja />);
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /^Todas/ })).toHaveAttribute("aria-selected", "true"),
    );
  });

  it("sin nada elegido se abre en pendientes", async () => {
    renderizar(fuenteConDos(), <Bandeja />);
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
  });

  it("con «recordar servidor» apagado, el servidor guardado en este navegador se ignora", async () => {
    localStorage.setItem("jah-servidor-social", "b");
    const f = fuenteConDos();
    await f.ajustes.guardar({ bandeja: { recordarServidor: false } });
    renderizar(f, <Bandeja />);
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Servidor" })).toHaveValue("a"),
    );
  });

  it("el servidor favorito manda sobre el recordado y la estrella lo marca y lo quita", async () => {
    localStorage.setItem("jah-servidor-social", "a");
    const f = fuenteConDos();
    await f.ajustes.guardar({ bandeja: { servidorFavorito: "b" } });
    renderizar(f, <Bandeja />);
    const selector = await screen.findByRole("combobox", { name: "Servidor" });
    await waitFor(() => expect(selector).toHaveValue("b"));
    const estrella = screen.getByRole("button", { name: /Favorito/ });
    expect(estrella).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(estrella);
    await waitFor(async () =>
      expect((await f.ajustes.obtener()).bandeja.servidorFavorito).toBeNull(),
    );
  });

  it("un favorito que ya no existe se ignora sin error", async () => {
    const f = fuenteConDos();
    await f.ajustes.guardar({ bandeja: { servidorFavorito: "borrado" } });
    renderizar(f, <Bandeja />);
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Servidor" })).toHaveValue("a"),
    );
  });

  it("con «recordar servidor» encendido (defecto) sí vale el guardado", async () => {
    localStorage.setItem("jah-servidor-social", "b");
    renderizar(fuenteConDos(), <Bandeja />);
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Servidor" })).toHaveValue("b"),
    );
  });

  it("la tarjeta de Preferencias guarda pestaña, orden y recordar en la cuenta", async () => {
    const usuario = userEvent.setup();
    const f = fuenteConDos();
    renderizar(f, <AjustesBandeja />);
    const pestana = await screen.findByLabelText("Pestaña con la que se abre");
    await waitFor(() => expect(pestana).toBeEnabled());
    await usuario.selectOptions(pestana, "failed");
    await usuario.selectOptions(screen.getByLabelText("Orden de la lista"), "created_desc");
    await usuario.click(screen.getByRole("checkbox", { name: /Recordar el último servidor/ }));
    await waitFor(async () =>
      expect((await f.ajustes.obtener()).bandeja).toEqual({
        orden: "created_desc",
        pestanaInicial: "failed",
        recordarServidor: false,
        servidorFavorito: null,
      }),
    );
  });
});
