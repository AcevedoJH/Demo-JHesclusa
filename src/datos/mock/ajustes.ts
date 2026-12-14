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
  MODOS_CORREO_FALLO,
  TIPOS_AVISO,
  type AjustesUsuario,
} from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

export function crearFuenteAjustesMock(opciones: { latenciaMs?: number } = {}): FuenteAjustes {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  let ajustes: AjustesUsuario = {
    diasPapelera: DIAS_PAPELERA_DEFECTO,
    idiomaNotificaciones: null,
    avisos: {
      silenciados: [],
      alertasToken: { instagram: false, gateway: false },
      correoServidorCaido: true,
      correoFalloPublicacion: "instant",
    },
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
    avisos: {
      ...ajustes.avisos,
      silenciados: [...ajustes.avisos.silenciados],
      alertasToken: { ...ajustes.avisos.alertasToken },
    },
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
      const av = cambios.avisos;
      if (av) {
        if (
          (av.silenciados !== undefined && av.silenciados.some((t) => !TIPOS_AVISO.includes(t))) ||
          (av.alertasToken !== undefined &&
            (typeof av.alertasToken.instagram !== "boolean" ||
              typeof av.alertasToken.gateway !== "boolean")) ||
          (av.correoServidorCaido !== undefined && typeof av.correoServidorCaido !== "boolean") ||
          (av.correoFalloPublicacion !== undefined &&
            !(MODOS_CORREO_FALLO as readonly string[]).includes(av.correoFalloPublicacion))
        )
          throw new ErrorFuente("validacion");
        ajustes = { ...ajustes, avisos: { ...ajustes.avisos, ...av } };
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
