// @vitest-environment node
// F6 · 6.5c: el MCP multiuso no emite eventos; el concentrador lo consulta y genera los eventos al ver cambios.
import { describe, expect, it } from "vitest";
import { ConcentradorEventos, type EventoParaCliente } from "@/servidor/mcp/concentradorEventos";

type T = { id: string; status: string; version: number };

async function hasta(cond: () => boolean) {
  for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => setTimeout(r, 5));
  expect(cond()).toBe(true);
}

describe("sondeo de un servidor multiuso", () => {
  it("no avisa de lo que ya había y genera creado, cambio de estado y cambio de versión", async () => {
    let trabajos: T[] = [{ id: "a", status: "pending_approval", version: 1 }];
    const c = new ConcentradorEventos(
      async () => ({ nombre: "Multi", sondear: async () => trabajos }),
      () => new Promise((r) => setTimeout(r, 5)),
      5,
    );
    const eventos: EventoParaCliente[] = [];
    const baja = c.suscribir("s1", (e) => eventos.push(e));
    await new Promise((r) => setTimeout(r, 40));
    expect(eventos).toHaveLength(0); // lo existente no es «nuevo»

    trabajos = [...trabajos, { id: "b", status: "pending_approval", version: 1 }];
    await hasta(() => eventos.length === 1);
    expect(eventos[0]!.nombre).toBe("job.created");
    expect(JSON.parse(eventos[0]!.datos).job).toMatchObject({
      id: "b",
      server_id: "s1",
      server_name: "Multi",
    });

    trabajos = [{ id: "a", status: "pending", version: 2 }, trabajos[1]!];
    await hasta(() => eventos.length === 2);
    expect(eventos[1]!.nombre).toBe("job.status_changed");
    expect(JSON.parse(eventos[1]!.datos).previous_status).toBe("pending_approval");

    trabajos = [trabajos[0]!, { id: "b", status: "pending_approval", version: 2 }];
    await hasta(() => eventos.length === 3);
    expect(eventos[2]!.nombre).toBe("job.updated");
    baja();
  });

  it("si el MCP falla un turno, sigue y no inventa eventos", async () => {
    let falla = true;
    const c = new ConcentradorEventos(
      async () => ({
        nombre: "M",
        sondear: async () => {
          if (falla) throw new Error("caído");
          return [{ id: "a", status: "pending_approval", version: 1 }];
        },
      }),
      () => new Promise((r) => setTimeout(r, 5)),
      5,
    );
    const eventos: EventoParaCliente[] = [];
    const baja = c.suscribir("s1", (e) => eventos.push(e));
    await new Promise((r) => setTimeout(r, 30));
    falla = false;
    await new Promise((r) => setTimeout(r, 30));
    expect(eventos).toHaveLength(0); // la primera lectura buena es el punto de partida
    baja();
  });
});
