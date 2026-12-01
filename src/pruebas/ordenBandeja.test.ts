// Pruebas del orden de la lista de la bandeja (funciones puras y orden recordado).
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Publicacion } from "@/datos/tipos";
import { guardarOrden, leerOrden, ordenar, ordenEfectivo, urgencia } from "@/lib/ordenBandeja";

const AHORA = Date.parse("2026-12-01T10:00:00Z");
const HORA = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

function pub(
  id: string,
  publicaEnH: number,
  creadaHaceH: number,
  extra: Partial<Publicacion> = {},
) {
  return {
    id,
    estado: "pending_approval",
    version: 1,
    creadaEn: iso(AHORA - creadaHaceH * HORA),
    actualizadaEn: iso(AHORA),
    publicarEn: iso(AHORA + publicaEnH * HORA),
    creadaPor: "agent",
    servidor: "S",
    medio: { tipo: "IMAGE", url: "https://x/y.jpg" },
    ediciones: [],
    ...extra,
  } as Publicacion;
}

const ids = (l: Publicacion[]) => l.map((p) => p.id);

describe("ordenEfectivo", () => {
  it("en «auto», lo urgente primero en Pendientes y En cola, y lo más reciente en el resto", () => {
    expect(ordenEfectivo("auto", "pending_approval")).toBe("publish_asc");
    expect(ordenEfectivo("auto", "pending")).toBe("publish_asc");
    for (const f of ["published", "rejected", "all", "trash"])
      expect(ordenEfectivo("auto", f)).toBe("publish_desc");
  });
  it("un orden elegido manda sobre la pestaña", () => {
    expect(ordenEfectivo("created_asc", "pending_approval")).toBe("created_asc");
  });
});

describe("ordenar", () => {
  const lista = [pub("a", 48, 1), pub("b", 5, 10), pub("c", -2, 3), pub("d", 24, 20)];
  it("por fecha de publicación: la más próxima primero (las vencidas, antes aún)", () => {
    expect(ids(ordenar(lista, "publish_asc"))).toEqual(["c", "b", "d", "a"]);
  });
  it("por fecha de publicación: la más lejana primero", () => {
    expect(ids(ordenar(lista, "publish_desc"))).toEqual(["a", "d", "b", "c"]);
  });
  it("por fecha de entrada: más reciente o más antigua primero", () => {
    expect(ids(ordenar(lista, "created_desc"))).toEqual(["a", "c", "b", "d"]);
    expect(ids(ordenar(lista, "created_asc"))).toEqual(["d", "b", "c", "a"]);
  });
  it("una propuesta nueva NO sube por llegar la última: se coloca por su fecha", () => {
    const nueva = pub("nueva", 100, 0);
    expect(ids(ordenar([...lista, nueva], "publish_asc"))).toEqual(["c", "b", "d", "a", "nueva"]);
  });
  it("no modifica la lista original y desempata de forma estable", () => {
    const iguales = [pub("z", 5, 2), pub("y", 5, 2)];
    const copia = [...iguales];
    expect(ids(ordenar(iguales, "publish_asc"))).toEqual(["y", "z"]);
    expect(iguales).toEqual(copia);
  });
});

describe("urgencia", () => {
  it("marca «vencida» si ya pasó la hora y «pronto» si falta menos de 24 h", () => {
    expect(urgencia(pub("a", -1, 1), AHORA)).toBe("vencida");
    expect(urgencia(pub("a", 5, 1), AHORA)).toBe("pronto");
    expect(urgencia(pub("a", 30, 1), AHORA)).toBeNull();
  });
  it("solo aplica a lo pendiente o en cola, y no a la papelera", () => {
    expect(urgencia(pub("a", 5, 1, { estado: "pending" }), AHORA)).toBe("pronto");
    expect(urgencia(pub("a", 5, 1, { estado: "published" }), AHORA)).toBeNull();
    expect(urgencia(pub("a", 5, 1, { estado: "rejected" }), AHORA)).toBeNull();
    expect(
      urgencia(
        pub("a", 5, 1, { enPapelera: { desde: iso(AHORA), estadoAnterior: "pending_approval" } }),
        AHORA,
      ),
    ).toBeNull();
  });
});

describe("orden recordado", () => {
  beforeEach(() => localStorage.clear());
  it("por defecto es «auto» y se recupera lo guardado", () => {
    expect(leerOrden()).toBe("auto");
    guardarOrden("created_asc");
    expect(leerOrden()).toBe("created_asc");
  });
  it("ignora un valor guardado que no es válido", () => {
    localStorage.setItem("jah-orden-bandeja", "por_nombre");
    expect(leerOrden()).toBe("auto");
  });
  it("tolera que el almacenamiento falle", () => {
    const espiaLeer = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    const espiaGuardar = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    expect(leerOrden()).toBe("auto");
    expect(() => guardarOrden("publish_desc")).not.toThrow();
    espiaLeer.mockRestore();
    espiaGuardar.mockRestore();
  });
});
