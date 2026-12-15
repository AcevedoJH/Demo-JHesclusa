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
  FORMATOS_HORA,
  ANTELACIONES_AVISO,
  DENSIDADES,
  MAX_VIGENCIA_DIAS,
  ORDENES_BANDEJA,
  PESTANAS_INICIALES,
  MINUTOS_INACTIVIDAD,
  MODOS_SESIONES_CLAVE,
  TAMANOS_TEXTO,
  MODOS_CORREO_FALLO,
  ZONA_HORARIA_DEFECTO,
  TIPOS_AVISO,
  type AjustesUsuario,
} from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

/** ¿Es una zona horaria IANA que este navegador conoce? */
function zonaValida(z: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: z });
    return /^[A-Za-z]/.test(z);
  } catch {
    return false;
  }
}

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
      correoServidorCaidoServidores: null,
      correoFalloPublicacion: "instant",
    },
    pantalla: { zonaHoraria: ZONA_HORARIA_DEFECTO, formatoHora: "auto" },
    seguridad: {
      cierreInactividadMin: null,
      avisoDispositivoNuevo: true,
      sesionesAlCambiarClave: "all",
    },
    pausa: { activa: false, hasta: null },
    aspecto: { tema: null, idioma: null },
    accesibilidad: {
      reducirMovimiento: false,
      contrasteAlto: false,
      tamanoTexto: "normal",
      densidad: "comfortable",
    },
    bandeja: {
      orden: "auto",
      pestanaInicial: "pending_approval",
      recordarServidor: true,
      servidorFavorito: null,
    },
    tokens: { gatewayDias: 90, gatewayAvisoDias: null, instagramDias: 60 },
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
    pantalla: { ...ajustes.pantalla },
    seguridad: { ...ajustes.seguridad },
    pausa: { ...ajustes.pausa },
    aspecto: { ...ajustes.aspecto },
    accesibilidad: { ...ajustes.accesibilidad },
    bandeja: { ...ajustes.bandeja },
    tokens: { ...ajustes.tokens },
    avisos: {
      ...ajustes.avisos,
      silenciados: [...ajustes.avisos.silenciados],
      alertasToken: { ...ajustes.avisos.alertasToken },
    },
  });

  return {
    async registrarActividad() {
      /* La demo no tiene servidor que cierre la sesión. */
    },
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
          (av.correoServidorCaidoServidores != null &&
            (!Array.isArray(av.correoServidorCaidoServidores) ||
              av.correoServidorCaidoServidores.length === 0)) ||
          (av.correoFalloPublicacion !== undefined &&
            !(MODOS_CORREO_FALLO as readonly string[]).includes(av.correoFalloPublicacion))
        )
          throw new ErrorFuente("validacion");
        ajustes = { ...ajustes, avisos: { ...ajustes.avisos, ...av } };
      }
      const se = cambios.seguridad;
      if (se) {
        const m = se.cierreInactividadMin;
        if (
          m !== undefined &&
          m !== null &&
          !(MINUTOS_INACTIVIDAD as readonly number[]).includes(m)
        )
          throw new ErrorFuente("validacion");
        if (se.avisoDispositivoNuevo !== undefined && typeof se.avisoDispositivoNuevo !== "boolean")
          throw new ErrorFuente("validacion");
        if (
          se.sesionesAlCambiarClave !== undefined &&
          !(MODOS_SESIONES_CLAVE as readonly string[]).includes(se.sesionesAlCambiarClave)
        )
          throw new ErrorFuente("validacion");
        ajustes = { ...ajustes, seguridad: { ...ajustes.seguridad, ...se } };
      }
      const asp = cambios.aspecto;
      if (asp) {
        if (
          (asp.tema != null && !["light", "dark", "system"].includes(asp.tema)) ||
          (asp.idioma != null && !["es", "en"].includes(asp.idioma))
        )
          throw new ErrorFuente("validacion");
        ajustes = { ...ajustes, aspecto: { ...ajustes.aspecto, ...asp } };
      }
      const tks = cambios.tokens;
      if (tks) {
        const dia = (d: unknown) =>
          typeof d === "number" && Number.isInteger(d) && d >= 1 && d <= MAX_VIGENCIA_DIAS;
        if (
          (tks.gatewayDias != null && !dia(tks.gatewayDias)) ||
          (tks.instagramDias !== undefined && !dia(tks.instagramDias)) ||
          (tks.gatewayAvisoDias != null &&
            !(ANTELACIONES_AVISO as readonly number[]).includes(tks.gatewayAvisoDias))
        )
          throw new ErrorFuente("validacion");
        ajustes = { ...ajustes, tokens: { ...ajustes.tokens, ...tks } };
      }
      const ban = cambios.bandeja;
      if (ban) {
        if (
          (ban.orden !== undefined && !ORDENES_BANDEJA.includes(ban.orden)) ||
          (ban.pestanaInicial !== undefined && !PESTANAS_INICIALES.includes(ban.pestanaInicial)) ||
          (typeof ban.servidorFavorito === "string" &&
            !/^[A-Za-z0-9_-]{1,64}$/.test(ban.servidorFavorito))
        )
          throw new ErrorFuente("validacion");
        ajustes = { ...ajustes, bandeja: { ...ajustes.bandeja, ...ban } };
      }
      const acc = cambios.accesibilidad;
      if (acc) {
        if (
          (acc.tamanoTexto !== undefined && !TAMANOS_TEXTO.includes(acc.tamanoTexto)) ||
          (acc.densidad !== undefined && !DENSIDADES.includes(acc.densidad))
        )
          throw new ErrorFuente("validacion");
        ajustes = { ...ajustes, accesibilidad: { ...ajustes.accesibilidad, ...acc } };
      }
      const pz = cambios.pausa;
      if (pz) {
        if (
          (pz.activa !== undefined && typeof pz.activa !== "boolean") ||
          (pz.hasta !== undefined && pz.hasta !== null && !/^\d{4}-\d{2}-\d{2}$/.test(pz.hasta))
        )
          throw new ErrorFuente("validacion");
        const nueva = { ...ajustes.pausa, ...pz };
        // Al quitar la pausa se olvida la fecha, como hace el servidor.
        ajustes = { ...ajustes, pausa: nueva.activa ? nueva : { activa: false, hasta: null } };
      }
      const pa = cambios.pantalla;
      if (pa) {
        if (
          (pa.zonaHoraria !== undefined && !zonaValida(pa.zonaHoraria)) ||
          (pa.formatoHora !== undefined &&
            !(FORMATOS_HORA as readonly string[]).includes(pa.formatoHora))
        )
          throw new ErrorFuente("validacion");
        ajustes = { ...ajustes, pantalla: { ...ajustes.pantalla, ...pa } };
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
