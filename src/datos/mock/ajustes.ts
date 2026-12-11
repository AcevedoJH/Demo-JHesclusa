/**
 * Ajustes de la persona (EJEMPLO): hoy, el plazo de borrado automático de la papelera.
 * Solo se admiten los plazos aprobados (7, 14, 30, 60 y 90 días); por defecto 30. El borrado
 * automático real lo hará el backend del panel (doc 26, MCP-07); aquí solo se guarda la elección.
 */
import { ErrorFuente } from "../errores";
import type { FuenteAjustes } from "../fuente";
import {
  CLAVES_CONFIRMACION,
  DIAS_PAPELERA,
  DIAS_PAPELERA_DEFECTO,
  type AjustesUsuario,
} from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

export function crearFuenteAjustesMock(opciones: { latenciaMs?: number } = {}): FuenteAjustes {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  let ajustes: AjustesUsuario = {
    diasPapelera: DIAS_PAPELERA_DEFECTO,
    idiomaNotificaciones: null,
    // Por defecto se pide confirmación en todas las acciones.
    confirmaciones: {
      revocarToken: true,
      revocarInvitacion: true,
      enviarAPapelera: true,
      desconectarServidor: true,
    },
  };
  const copia = (): AjustesUsuario => ({
    ...ajustes,
    confirmaciones: { ...ajustes.confirmaciones },
  });

  return {
    async obtener() {
      await esperar();
      return copia();
    },
    async guardar(cambios) {
      await esperar();
      const dias = cambios.diasPapelera;
      if (dias !== undefined) {
        if (!(DIAS_PAPELERA as readonly number[]).includes(dias))
          throw new ErrorFuente("validacion");
        ajustes = { ...ajustes, diasPapelera: dias };
      }
      const lang = cambios.idiomaNotificaciones;
      if (lang !== undefined) {
        if (lang !== null && lang !== "es" && lang !== "en") throw new ErrorFuente("validacion");
        ajustes = { ...ajustes, idiomaNotificaciones: lang };
      }
      for (const [clave, pedir] of Object.entries(cambios.confirmaciones ?? {})) {
        if (
          !(CLAVES_CONFIRMACION as readonly string[]).includes(clave) ||
          typeof pedir !== "boolean"
        )
          throw new ErrorFuente("validacion");
        ajustes.confirmaciones[clave as keyof typeof ajustes.confirmaciones] = pedir;
      }
      return copia();
    },
  };
}
