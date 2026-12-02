/**
 * Arma el archivo «Descargar mis datos» (derecho de acceso y portabilidad, RGPD arts. 15 y 20).
 * Incluye lo que la persona tiene en la plataforma (cuenta, servidores con sus declaraciones y
 * nombres de tokens) pero NUNCA secretos: ni contraseñas, ni los valores de los tokens, ni las
 * credenciales de los servidores (el servidor real tampoco los devuelve, doc 06).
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
    // El registro sellado completo (texto aceptado, IP, sellos y estado de la cadena).
    declaracionesDeConfianza: declaraciones,
    tokens: tokens.map((t) => ({ nombre: t.nombre, creadoEn: t.creadoEn, estado: t.estado })),
  };
}
