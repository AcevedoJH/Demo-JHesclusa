// @vitest-environment node
// Registro sellado de declaraciones de confianza (BE-6, 6.2): solo añadir, cadena HMAC, revocación.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { declaracionesConfianza, hostsBloqueados } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import {
  claveSello,
  registrarDeclaracion,
  revocarDeclaraciones,
  verificarCadena,
  type DatosDeclaracion,
} from "@/servidor/confianza/sello";
import { crearBdPrueba } from "./bdPrueba";

let bd: Bd;
let cerrar: () => Promise<void>;
const clave = claveSello("secreto-de-prueba-de-al-menos-32-caracteres");

beforeAll(async () => {
  ({ bd, cerrar } = await crearBdPrueba());
});
afterAll(() => cerrar());

let n = 0;
const datos = (usuario: string, extra: Partial<DatosDeclaracion> = {}): DatosDeclaracion => ({
  usuario,
  servidorId: `srv-${++n}`,
  servidorNombre: "Notas",
  urlCanonica: "https://mcp.ejemplo.com/mcp",
  host: "mcp.ejemplo.com",
  textoVersion: "2026-12-1",
  textoSha256: "a".repeat(64),
  terminosVersion: "2026-12-1",
  confirmadoCon: "password",
  ip: "203.0.113.5",
  userAgent: "Prueba",
  huellaHerramientas: "b".repeat(64),
  ...extra,
});

describe("declaraciones de confianza", () => {
  it("encadena las filas de una persona y la cadena verifica", async () => {
    const a = await registrarDeclaracion(bd, clave, datos("ana"));
    const b = await registrarDeclaracion(bd, clave, datos("ana", { motivo: "reconfirmacion" }));
    expect([a.secuencia, a.selloPrevio]).toEqual([1, ""]);
    expect([b.secuencia, b.selloPrevio]).toEqual([2, a.recordHmac]);
    const otro = await registrarDeclaracion(bd, clave, datos("bea"));
    expect(otro.secuencia).toBe(1); // cada persona tiene su cadena
    const r = await verificarCadena(bd, clave);
    expect(r).toMatchObject({ ok: true, problemas: [] });
    expect(r.revisadas).toBeGreaterThanOrEqual(3);
  });

  it("altas simultáneas de la misma persona no repiten secuencia", async () => {
    await Promise.all(
      Array.from({ length: 6 }, () => registrarDeclaracion(bd, clave, datos("carla"))),
    );
    const r = await verificarCadena(bd, clave, "carla");
    expect(r).toMatchObject({ ok: true, revisadas: 6 });
  });

  it("la base impide borrar, vaciar y modificar campos (solo revocada_en una vez)", async () => {
    const f = await registrarDeclaracion(bd, clave, datos("dani"));
    const rechaza = (q: ReturnType<typeof sql>) => expect(bd.execute(q)).rejects.toThrow();
    await rechaza(sql`delete from declaraciones_confianza where id = ${f.id}`);
    await rechaza(sql`truncate declaraciones_confianza`);
    await rechaza(sql`update declaraciones_confianza set host = 'otro.com' where id = ${f.id}`);
    await rechaza(sql`update declaraciones_confianza set record_hmac = 'x' where id = ${f.id}`);
    await rechaza(
      sql`update declaraciones_confianza set host = 'otro.com', revocada_en = now() where id = ${f.id}`,
    );
    // Lo único permitido: revocar, una vez.
    await bd.execute(
      sql`update declaraciones_confianza set revocada_en = now() where id = ${f.id}`,
    );
    await rechaza(sql`update declaraciones_confianza set revocada_en = null where id = ${f.id}`);
    await rechaza(sql`update declaraciones_confianza set revocada_en = now() where id = ${f.id}`);
    expect((await verificarCadena(bd, clave, "dani")).ok).toBe(true); // revocar no rompe el sello
  });

  it("revocarDeclaraciones marca las del servidor y no borra nada; es idempotente", async () => {
    const f = await registrarDeclaracion(bd, clave, datos("eva"));
    expect(await revocarDeclaraciones(bd, f.servidorId)).toBe(1);
    expect(await revocarDeclaraciones(bd, f.servidorId)).toBe(0);
    const filas = await bd.select().from(declaracionesConfianza);
    expect(filas.find((x) => x.id === f.id)?.revocadaEn).toBeInstanceOf(Date);
  });

  it("detecta manipulación con el disparador desactivado (sello, hueco y enlace)", async () => {
    await registrarDeclaracion(bd, clave, datos("fran"));
    const dos = await registrarDeclaracion(bd, clave, datos("fran"));
    await registrarDeclaracion(bd, clave, datos("fran"));
    await bd.execute(
      sql`alter table declaraciones_confianza disable trigger declaraciones_sin_cambios`,
    );
    try {
      await bd.execute(
        sql`update declaraciones_confianza set host = 'falso.com' where id = ${dos.id}`,
      );
      const alterada = await verificarCadena(bd, clave, "fran");
      expect(alterada.ok).toBe(false);
      expect(alterada.problemas).toEqual([
        expect.objectContaining({ secuencia: 2, motivo: "sello" }),
      ]);
      await bd.execute(
        sql`update declaraciones_confianza set host = 'mcp.ejemplo.com' where id = ${dos.id}`,
      );
      expect((await verificarCadena(bd, clave, "fran")).ok).toBe(true);
      await bd.execute(sql`delete from declaraciones_confianza where id = ${dos.id}`);
      const hueco = await verificarCadena(bd, clave, "fran");
      expect(hueco.problemas.map((p) => p.motivo)).toEqual(
        expect.arrayContaining(["hueco", "enlace"]),
      );
    } finally {
      await bd.execute(
        sql`alter table declaraciones_confianza enable trigger declaraciones_sin_cambios`,
      );
    }
  });

  it("una clave distinta no valida los sellos", async () => {
    await registrarDeclaracion(bd, clave, datos("gema"));
    const r = await verificarCadena(
      bd,
      claveSello("otro-secreto-de-prueba-de-32-caracteres!!"),
      "gema",
    );
    expect(r.ok).toBe(false);
  });

  it("hosts_bloqueados guarda un host una sola vez", async () => {
    await bd.insert(hostsBloqueados).values({ host: "malo.com", bloqueadoPor: "titular" });
    await expect(
      bd.insert(hostsBloqueados).values({ host: "malo.com", bloqueadoPor: "titular" }),
    ).rejects.toThrow();
  });
});
