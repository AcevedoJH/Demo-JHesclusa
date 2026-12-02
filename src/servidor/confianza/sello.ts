/**
 * Registro sellado de declaraciones de confianza (doc 12 §4, BE-6 paso 6.2).
 *
 * Cada declaración lleva un sello HMAC-SHA256 que cubre sus campos y el sello de la anterior de la MISMA
 * persona: quitar, reordenar o alterar una fila rompe la cadena y `verificarCadena` lo detecta. La base de
 * datos impide además borrar/modificar (disparador de la migración 0009). El sello se calcula con una clave
 * DERIVADA del secreto del servicio (nunca el secreto tal cual).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { declaracionesConfianza } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

export type FilaDeclaracion = typeof declaracionesConfianza.$inferSelect;

export interface DatosDeclaracion {
  usuario: string;
  servidorId: string;
  servidorNombre: string;
  urlCanonica: string;
  host: string;
  textoVersion: string;
  textoSha256: string;
  terminosVersion: string;
  confirmadoCon: "password" | "passkey";
  sesionId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  huellaHerramientas?: string | null;
  motivo?: "alta" | "reconfirmacion";
}

/** Clave de sellado derivada del secreto del servicio. */
export function claveSello(secreto: string): Buffer {
  return createHmac("sha256", secreto).update("jah:declaraciones:v1").digest();
}

/** Campos que cubre el sello (todos menos `revocada_en`, que es lo único que puede cambiar, y el propio sello). */
function contenido(f: Omit<FilaDeclaracion, "recordHmac" | "revocadaEn">): string {
  // Orden y formato FIJOS: cambiarlos invalidaría los sellos ya guardados.
  return JSON.stringify([
    f.id,
    f.usuario,
    f.secuencia,
    f.servidorId,
    f.servidorNombre,
    f.urlCanonica,
    f.host,
    f.textoVersion,
    f.textoSha256,
    f.terminosVersion,
    f.confirmadoCon,
    f.sesionId,
    f.ip,
    f.userAgent,
    f.aceptadaEn.toISOString(),
    f.huellaHerramientas,
    f.motivo,
    f.selloPrevio,
  ]);
}

export function calcularSello(
  clave: Buffer,
  f: Omit<FilaDeclaracion, "recordHmac" | "revocadaEn">,
): string {
  return createHmac("sha256", clave).update(contenido(f)).digest("base64url");
}

function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Añade una declaración a la cadena de la persona. Es atómico: un bloqueo por persona dentro de la
 * transacción evita que dos altas simultáneas se lleven la misma `secuencia` (el índice único es la red de seguridad).
 */
export async function registrarDeclaracion(
  bd: Bd,
  clave: Buffer,
  d: DatosDeclaracion,
): Promise<FilaDeclaracion> {
  return bd.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${"decl:" + d.usuario}, 0))`,
    );
    const [ultima] = await tx
      .select({
        secuencia: declaracionesConfianza.secuencia,
        recordHmac: declaracionesConfianza.recordHmac,
      })
      .from(declaracionesConfianza)
      .where(eq(declaracionesConfianza.usuario, d.usuario))
      .orderBy(sql`${declaracionesConfianza.secuencia} desc`)
      .limit(1);
    const base = {
      id: crypto.randomUUID(),
      usuario: d.usuario,
      secuencia: (ultima?.secuencia ?? 0) + 1,
      servidorId: d.servidorId,
      servidorNombre: d.servidorNombre,
      urlCanonica: d.urlCanonica,
      host: d.host,
      textoVersion: d.textoVersion,
      textoSha256: d.textoSha256,
      terminosVersion: d.terminosVersion,
      confirmadoCon: d.confirmadoCon,
      sesionId: d.sesionId ?? null,
      ip: d.ip ?? null,
      userAgent: d.userAgent?.slice(0, 300) ?? null,
      aceptadaEn: new Date(),
      huellaHerramientas: d.huellaHerramientas ?? null,
      motivo: d.motivo ?? "alta",
      selloPrevio: ultima?.recordHmac ?? "",
    };
    const [fila] = await tx
      .insert(declaracionesConfianza)
      .values({ ...base, recordHmac: calcularSello(clave, base) })
      .returning();
    return fila;
  });
}

/** Marca como revocadas las declaraciones de un servidor (al eliminarlo). No borra nada. */
export async function revocarDeclaraciones(
  bd: Bd,
  servidorId: string,
  cuando = new Date(),
): Promise<number> {
  const filas = await bd
    .update(declaracionesConfianza)
    .set({ revocadaEn: cuando })
    .where(
      and(
        eq(declaracionesConfianza.servidorId, servidorId),
        isNull(declaracionesConfianza.revocadaEn),
      ),
    )
    .returning({ id: declaracionesConfianza.id });
  return filas.length;
}

export type ProblemaCadena = {
  usuario: string;
  secuencia: number;
  id: string;
  motivo: "sello" | "enlace" | "hueco";
};

export interface ResultadoCadena {
  ok: boolean;
  revisadas: number;
  problemas: ProblemaCadena[];
}

/** Recorre las cadenas (todas, o la de una persona) y comprueba sellos, enlaces y que no falte ninguna fila. */
export async function verificarCadena(
  bd: Bd,
  clave: Buffer,
  usuario?: string,
): Promise<ResultadoCadena> {
  const q = bd.select().from(declaracionesConfianza);
  const filas = await (usuario ? q.where(eq(declaracionesConfianza.usuario, usuario)) : q).orderBy(
    asc(declaracionesConfianza.usuario),
    asc(declaracionesConfianza.secuencia),
  );
  const problemas: ProblemaCadena[] = [];
  let actual = "";
  let sello = "";
  let secuencia = 0;
  for (const f of filas) {
    if (f.usuario !== actual) {
      actual = f.usuario;
      sello = "";
      secuencia = 0;
    }
    const nota = (motivo: ProblemaCadena["motivo"]) =>
      problemas.push({ usuario: f.usuario, secuencia: f.secuencia, id: f.id, motivo });
    if (f.secuencia !== secuencia + 1) nota("hueco");
    if (f.selloPrevio !== sello) nota("enlace");
    const { recordHmac, ...conRevocada } = f;
    const { revocadaEn, ...resto } = conRevocada;
    void revocadaEn;
    if (!iguales(recordHmac, calcularSello(clave, resto))) nota("sello");
    sello = f.recordHmac;
    secuencia = f.secuencia;
  }
  return { ok: problemas.length === 0, revisadas: filas.length, problemas };
}
