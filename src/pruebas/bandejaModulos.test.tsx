// Inbox of a multipurpose server: module badge, read-only detail of an email and a webhook.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Bandeja } from "@/componentes/panel/Bandeja";
import { ProveedorBandeja } from "@/componentes/panel/ProveedorBandeja";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import type { Publicacion } from "@/datos/tipos";
import { aPublicacion, EsquemaPost } from "@/datos/http/esquemas";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/inbox",
}));

beforeEach(() => localStorage.clear());

const base = {
  version: 1,
  creadaEn: "2026-12-10T10:00:00.000Z",
  actualizadaEn: "2026-12-10T10:00:00.000Z",
  publicarEn: "2026-12-10T10:00:00.000Z",
  creadaPor: "agent",
  servidor: "Mi multiuso",
  medio: { tipo: "IMAGE" as const, url: "" },
  ediciones: [],
};
const CORREO: Publicacion = {
  ...base,
  id: "m-correo",
  estado: "pending_approval",
  modulo: "email",
  texto: "Resumen de la semana",
  datosModulo: {
    para: ["ana@ejemplo.com"],
    asunto: "Resumen de la semana",
    cuerpo: "Hola Ana, este es el resumen.",
    numDestinatarios: 1,
  },
};
const BORRADO: Publicacion = {
  ...base,
  id: "m-borrado",
  estado: "rejected",
  modulo: "email",
  texto: "Aviso",
  rechazoMotivo: "No procede",
  datosModulo: { numDestinatarios: 2, contenidoBorrado: true },
};
const WEBHOOK: Publicacion = {
  ...base,
  id: "m-hook",
  estado: "pending_approval",
  modulo: "webhook",
  texto: "pedido.creado",
  datosModulo: { evento: "pedido.creado", carga: '{\n  "id": 7\n}' },
};

function renderizar() {
  const b = crearFuenteDatosMock(0);
  const f: FuenteDatos = {
    ...b,
    bandeja: {
      ...b.bandeja,
      listar: async () => [CORREO, BORRADO, WEBHOOK],
      obtener: async (id) => [CORREO, BORRADO, WEBHOOK].find((p) => p.id === id)!,
      suscribir: () => () => {},
    } as FuenteDatos["bandeja"],
  };
  render(
    <Proveedores>
      <ProveedorDatos fuente={f}>
        <ProveedorBandeja>
          <Bandeja />
        </ProveedorBandeja>
      </ProveedorDatos>
    </Proveedores>,
  );
  return f;
}

describe("Bandeja de un servidor multiuso", () => {
  it("muestra el módulo y el correo en solo lectura, sin campos editables", async () => {
    const u = userEvent.setup();
    renderizar();
    await u.click(await screen.findByRole("button", { name: /Resumen de la semana/ }));
    expect(await screen.findByText(/Solo lectura/)).toBeInTheDocument();
    expect(screen.getByText("ana@ejemplo.com")).toBeInTheDocument();
    expect(screen.getByText(/Hola Ana/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Texto de la publicación")).toBeNull();
    expect(screen.getByRole("button", { name: "Aprobar y enviar" })).toBeEnabled();
  });

  it("un correo con contenido borrado solo enseña la nota y no tiene botones", async () => {
    const u = userEvent.setup();
    renderizar();
    await u.click(await screen.findByRole("tab", { name: /Rechazadas/ }));
    await u.click(await screen.findByRole("button", { name: /Aviso/ }));
    expect(await screen.findByText(/Contenido borrado/)).toBeInTheDocument();
    expect(screen.getByText(/No procede/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprobar y enviar" })).toBeNull();
  });

  it("enseña el evento y la carga de un webhook y permite rechazarlo con motivo", async () => {
    const u = userEvent.setup();
    const f = renderizar();
    const rechazar = vi.spyOn(f.bandeja, "rechazar").mockResolvedValue({
      ...WEBHOOK,
      estado: "rejected",
      version: 2,
    });
    await u.click(await screen.findByRole("button", { name: /pedido\.creado/ }));
    expect(await screen.findByText(/"id": 7/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Rechazar" }));
    await u.type(await screen.findByLabelText(/Comentario/), "No lo esperaba");
    await u.click(screen.getAllByRole("button", { name: "Rechazar" }).at(-1)!);
    await waitFor(() => expect(rechazar).toHaveBeenCalledWith("m-hook", 1, "No lo esperaba"));
  });
});

describe("EsquemaPost con módulos", () => {
  it("traduce un correo sin medio ni fecha de publicación", () => {
    const p = aPublicacion(
      EsquemaPost.parse({
        id: "e1",
        status: "pending_approval",
        version: 1,
        created_at: "2026-12-10T10:00:00.000Z",
        updated_at: "2026-12-10T10:00:00.000Z",
        module: "email",
        to: ["a@b.es"],
        subject: "Hola",
        text: "Cuerpo",
        recipients_count: 1,
        content_erased: false,
        reason_code: null,
      }),
    );
    expect(p.modulo).toBe("email");
    expect(p.texto).toBe("Hola");
    expect(p.datosModulo).toMatchObject({ para: ["a@b.es"], asunto: "Hola", numDestinatarios: 1 });
    expect(p.publicarEn).toBe(p.creadaEn);
  });

  it("traduce un Reel con su opción de feed; en una foto esa opción se ignora", () => {
    const base = {
      id: "r1",
      status: "pending_approval",
      version: 1,
      created_at: "2026-12-10T10:00:00.000Z",
      updated_at: "2026-12-10T10:00:00.000Z",
    };
    const reel = aPublicacion(
      EsquemaPost.parse({
        ...base,
        request: {
          media_type: "REELS",
          media_url: "https://cdn.ejemplo.com/a.mp4",
          share_to_feed: false,
        },
      }),
    );
    expect(reel.medio.tipo).toBe("REELS");
    expect(reel.enFeed).toBe(false);
    // `null` (the agent did not say) does not invent a value.
    const sinDato = aPublicacion(
      EsquemaPost.parse({
        ...base,
        request: {
          media_type: "REELS",
          media_url: "https://cdn.ejemplo.com/a.mp4",
          share_to_feed: null,
        },
      }),
    );
    expect(sinDato.enFeed).toBeUndefined();
    const foto = aPublicacion(
      EsquemaPost.parse({
        ...base,
        request: {
          media_type: "IMAGE",
          media_url: "https://cdn.ejemplo.com/a.jpg",
          share_to_feed: true,
        },
      }),
    );
    expect(foto.enFeed).toBeUndefined();
  });
});
