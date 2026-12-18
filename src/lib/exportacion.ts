/**
 * Builds the "Download my data" file (right of access and portability, GDPR arts. 15 and 20).
 * It includes what the person has on the platform (account, servers with their declarations and
 * token names) but NEVER secrets: no passwords, no token values, no
 * server credentials (the real server does not return them either).
 */
import type { FuenteDatos } from "@/datos/fuente";

export async function exportarMisDatos(datos: FuenteDatos) {
  const [cuenta, servidores, tokens, declaraciones] = await Promise.all([
    datos.cuenta.obtener(),
    datos.servidores.listar(),
    datos.tokens.listar(),
    datos.servidores.exportarDeclaraciones(),
  ]);
  return {
    generadoEn: new Date().toISOString(),
    cuenta: {
      correo: cuenta.correo,
      edadDeclaradaEl: cuenta.edadDeclaradaEl,
      dosFactores: cuenta.dosFactores,
      passkeys: cuenta.passkeys.map((p) => ({ nombre: p.nombre, creada: p.creada })),
      sesionesAbiertas: cuenta.sesiones.length,
    },
    servidores: servidores.map((s) => ({
      nombre: s.nombre,
      origen: s.origen,
      tipo: s.tipo,
      transporte: s.transporte,
      ...(s.declaracion ? { declaracionDeConfianza: s.declaracion } : {}),
    })),
    // The full sealed record (accepted text, IP, seals and chain status).
    declaracionesDeConfianza: declaraciones,
    tokens: tokens.map((t) => ({ nombre: t.nombre, creadoEn: t.creadoEn, estado: t.estado })),
  };
}
