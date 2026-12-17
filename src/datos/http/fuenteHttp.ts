/**
 * FUENTE DE DATOS «HTTP»: cumple el mismo contrato (`FuenteDatos`) que la fuente de ejemplo, pero
 * habla con la API del panel (doc 15) a través del cliente validado con Zod. Las pantallas no
 * cambian: solo se sustituye quién responde (ver `seleccion.ts`).
 *
 * Cada método indica la ruta que usa. Las rutas que el doc 15 aún no recogía están marcadas como
 * «(propuesta)» y listadas en el doc 30, para añadirlas al servidor cuando se construya.
 */
import { VERSION_ACTUAL_DECLARACION, huellaTextoNavegador } from "@/contenido/declaracionConfianza";
import { z } from "zod";
import { ErrorFuente } from "../errores";
import type {
  FuenteAcceso,
  FuenteAjustes,
  FuenteAvisos,
  FuenteBandeja,
  FuenteCatalogo,
  FuenteContacto,
  FuenteCuenta,
  FuenteDatos,
  FuenteBandejaDenuncias,
  FuenteDenuncias,
  FuenteInvitaciones,
  FuenteModeracion,
  FuenteServidores,
  FuenteTokens,
  FuenteUsuarios,
} from "../fuente";
import type { EventoBandeja, Publicacion, ResultadoRegistro } from "../tipos";
import { ClienteApi, type OpcionesCliente } from "./cliente";
import {
  DECISION_A_API,
  aAjustes,
  EsquemaAjustes,
  EsquemaAcuse,
  EsquemaDecisionDenuncia,
  EsquemaListaDenunciasRecibidas,
  EsquemaCaso,
  EsquemaCatalogo,
  EsquemaModulo,
  EsquemaModulos,
  EsquemaResultadoAccion,
  aModulo,
  EsquemaConfirmar2FA,
  EsquemaEstadisticas,
  EsquemaEstadoSuspendida,
  EsquemaAvisoDescartado,
  EsquemaAvisoResuelto,
  EsquemaAvisos,
  EsquemaAvisosVistos,
  EsquemaEventoAviso,
  EsquemaEventoPost,
  EsquemaActividad,
  EsquemaProveedoresSociales,
  EsquemaInicioSocial,
  EsquemaIdentidadSocial,
  EsquemaCuentasVinculadas,
  aCuentasVinculadas,
  EsquemaResumenCola,
  EsquemaSecciones,
  EsquemaHerramientas,
  EsquemaInicio2FA,
  EsquemaLogin,
  EsquemaInvitacionConCodigo,
  EsquemaInvitacionSola,
  EsquemaReenvio,
  EsquemaInvitacionPublica,
  EsquemaListaInvitaciones,
  EsquemaPost,
  EsquemaImpactoEliminar,
  EsquemaPolitica,
  EsquemaCambiosServidor,
  EsquemaDeclaraciones,
  EsquemaExternos,
  EsquemaHostBloqueado,
  EsquemaHostsBloqueados,
  EsquemaServidor,
  EsquemaServidorEliminado,
  EsquemaToken,
  EsquemaTokenCreado,
  EsquemaUsuarioListado,
  EsquemaFichaUsuario,
  EsquemaActividadPropia,
  EsquemaRegistroCuenta,
  EsquemaResultadoMedida,
  EsquemaVaciado,
  EsquemaYo,
  Pagina,
  aAcuseContacto,
  aAcuseDenuncia,
  aDenunciaRecibida,
  aAvisos,
  aCaso,
  aCatalogo,
  aEstadoCuenta,
  aEventoBandeja,
  aActividad,
  aResumenCola,
  aSecciones,
  aHerramienta,
  aInvitacion,
  aInvitacionConCodigo,
  aReenvio,
  aListaInvitaciones,
  aPublicacion,
  aAviso,
  aCambiosServidor,
  aDeclaraciones,
  aExternos,
  aHostBloqueado,
  aServidor,
  aToken,
  aTokenCreado,
  aUsuario,
  aUsuarioListado,
  aFichaUsuario,
} from "./esquemas";

const API = "/api/v1";

/** Lo mínimo que usamos de un `EventSource` (así se puede sustituir en las pruebas). */
export interface EventSourceLike {
  addEventListener(tipo: string, oyente: (e: { data: string }) => void): void;
  close(): void;
}

export interface OpcionesFuenteHttp extends OpcionesCliente {
  /** Servidor MCP cuya bandeja se muestra. Si no se indica, el primero de tipo `approval-queue`. */
  servidorBandejaId?: string;
  /**
   * Dirección del Worker de formularios (doc 43), sin barra final. Los formularios públicos (contacto y denuncias) van
   * ahí y NO al panel. Sin ella, enviar un formulario falla con `servidor` (no hay a dónde mandarlo).
   */
  urlFormularios?: string;
  /** Token de reCAPTCHA v3 para el formulario de contacto (se pide justo antes de enviar). */
  obtenerTokenCaptcha?: (accion: string) => Promise<string | undefined>;
  /** Abre el canal de tiempo real (SSE). Por defecto, `EventSource` del navegador. */
  crearEventSource?: (url: string) => EventSourceLike;
}

/** Tipos de evento SSE que escucha la bandeja. */
const EVENTOS: EventoBandeja["tipo"][] = [
  "job.created",
  "job.updated",
  "job.status_changed",
  "job.deleted",
];
/** Eventos del buzón de avisos que viajan por el mismo canal. */
const AVISOS_EVENTOS = ["notice.created", "notice.updated", "notice.resolved"];
/** Tope de páginas que se siguen en una lista (evita bucles si el servidor devolviera siempre cursor). */
const MAX_PAGINAS = 50;

export function crearFuenteDatosHttp(opciones: OpcionesFuenteHttp = {}): FuenteDatos {
  const c = new ClienteApi(opciones);

  /**
   * CANAL DE TIEMPO REAL COMPARTIDO. La bandeja y el buzón de avisos escuchan la misma conexión SSE
   * (`GET /api/v1/events`): se abre al llegar el primer oyente y se cierra al irse el último, así una pestaña
   * nunca gasta más de una conexión (el servidor limita las conexiones por persona).
   */
  const oyentesCanal = new Set<(tipo: string, datos: string) => void>();
  let canalAbierto: EventSourceLike | null = null;
  function escucharCanal(tipos: string[], oyente: (tipo: string, datos: string) => void) {
    const propio = (tipo: string, datos: string) => {
      if (tipos.includes(tipo)) oyente(tipo, datos);
    };
    if (!canalAbierto) {
      const abrir =
        opciones.crearEventSource ??
        ((url: string) => new EventSource(url) as unknown as EventSourceLike);
      const canal = abrir(`${(opciones.baseUrl ?? "") + API}/events`);
      for (const tipo of [...EVENTOS, ...AVISOS_EVENTOS]) {
        canal.addEventListener(tipo, (e) => oyentesCanal.forEach((o) => o(tipo, e.data)));
      }
      canalAbierto = canal;
    }
    oyentesCanal.add(propio);
    return () => {
      oyentesCanal.delete(propio);
      if (oyentesCanal.size === 0) {
        canalAbierto?.close();
        canalAbierto = null;
      }
    };
  }

  /** Sigue el cursor hasta juntar todos los elementos de una lista paginada. */
  async function todos<T extends z.ZodType>(
    ruta: string,
    esquema: T,
    consulta: Record<string, string> = {},
  ) {
    const items: z.infer<T>[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < MAX_PAGINAS; i++) {
      const pagina = await c.pedir({
        metodo: "GET",
        ruta,
        consulta: { limit: 100, ...consulta, ...(cursor ? { cursor } : {}) },
        esquema: Pagina(esquema),
      });
      items.push(...pagina.items);
      if (!pagina.next_cursor) break;
      cursor = pagina.next_cursor;
    }
    return items;
  }

  /* ------------------------------ acceso ------------------------------ */
  const acceso: FuenteAcceso = {
    // (propuesta) POST con el token en el cuerpo: así no queda en el historial ni en los registros.
    async consultarInvitacion(token) {
      try {
        const r = await c.pedir({
          metodo: "POST",
          ruta: `${API}/auth/invitation/validate`,
          cuerpo: { token },
          esquema: EsquemaInvitacionPublica,
        });
        return { correo: r.email };
      } catch (err) {
        // Invitación inválida, caducada o usada: un único resultado neutro.
        if (
          err instanceof ErrorFuente &&
          ["invitacion_invalida", "invitacion_bloqueada", "no_existe", "validacion"].includes(
            err.codigo,
          )
        ) {
          return null;
        }
        throw err;
      }
    },

    async verificarCorreo(token) {
      try {
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/auth/verify-email`,
          cuerpo: { token },
          esquema: null,
        });
        return true;
      } catch (err) {
        // Enlace inválido, caducado o gastado: un único resultado neutro (422 invalid_token → validación).
        if (err instanceof ErrorFuente && ["validacion", "no_existe"].includes(err.codigo))
          return false;
        throw err;
      }
    },

    async solicitarRecuperacion(correo) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/password/forgot`,
        cuerpo: { email: correo },
        esquema: null,
      });
    },

    async confirmarCambioCorreo(token) {
      return gastarEnlace(`${API}/auth/email-change/confirm`, token);
    },

    async confirmarCorreoRecuperacion(token) {
      return gastarEnlace(`${API}/auth/recovery-email/confirm`, token);
    },

    async revertirCambioCorreo(token) {
      return gastarEnlace(`${API}/auth/email-change/revert`, token);
    },

    async restablecerClave(token, nuevaClave, mantenerSesiones = false) {
      try {
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/auth/password/reset`,
          cuerpo: { token, new_password: nuevaClave, keep_sessions: mantenerSesiones },
          esquema: null,
        });
        return true;
      } catch (err) {
        // Enlace inválido, caducado o gastado: un único resultado neutro (422 invalid_token → validación).
        if (err instanceof ErrorFuente && ["validacion", "no_existe"].includes(err.codigo))
          return false;
        throw err;
      }
    },

    async registrar(s) {
      try {
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/auth/register`,
          cuerpo: {
            invitation_token: s.tokenInvitacion,
            invitation_code: s.codigo,
            email: s.correo,
            password: s.clave,
            birth_date: s.fechaNacimiento,
            age_declaration: s.declaraMayorEdad,
            terms_accepted: s.aceptaTerminos,
            username: s.nombreUsuario,
            full_name: s.nombreCompleto,
            identity_declaration: s.declaraIdentidad,
          },
          esquema: null,
        });
        return { ok: true };
      } catch (err) {
        if (!(err instanceof ErrorFuente)) throw err;
        const falla = (r: ResultadoRegistro) => r;
        if (err.codigo === "invitacion_invalida")
          return falla({
            ok: false,
            motivo: "invitacion",
            intentosRestantes: err.detalle.intentosRestantes ?? null,
          });
        if (err.codigo === "invitacion_bloqueada") return falla({ ok: false, motivo: "bloqueada" });
        if (err.codigo === "menor") return falla({ ok: false, motivo: "menor" });
        if (err.codigo === "validacion") return falla({ ok: false, motivo: "datos" });
        throw err;
      }
    },

    async estadoCuentaSuspendida() {
      const r = await c.pedir({
        metodo: "GET",
        ruta: `${API}/account/status`,
        esquema: EsquemaEstadoSuspendida,
      });
      return {
        estado: r.status,
        avisos: r.warnings,
        medida: r.measure
          ? {
              tipo: r.measure.type,
              categoria: r.measure.category,
              explicacion: r.measure.explanation,
              decididaEn: r.measure.decided_at,
            }
          : null,
        declaraciones: r.statements.map((d) => ({
          id: d.id,
          texto: d.text,
          creadaEn: d.created_at,
        })),
        puedeDeclarar: r.can_submit_statement,
        maxDeclaraciones: r.statements_max,
      };
    },

    async enviarDeclaracion(d) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/account/statement`,
        cuerpo: { text: d.texto },
        esquema: null,
      });
    },

    async obtenerSesion() {
      try {
        const yo = await c.pedir({
          metodo: "GET",
          ruta: `${API}/me`,
          consulta: { probe: 1 },
          esquema: EsquemaYo.nullable(),
        });
        return yo === null ? null : aUsuario(yo);
      } catch (err) {
        // Sin sesión no es un fallo: es «nadie ha entrado».
        if (err instanceof ErrorFuente && err.codigo === "no_autenticado") return null;
        throw err;
      }
    },

    async iniciarSesion(correo, clave) {
      try {
        const r = await c.pedir({
          metodo: "POST",
          ruta: `${API}/auth/login`,
          cuerpo: { email: correo, password: clave },
          esquema: EsquemaLogin,
        });
        // Con 2FA activado la contraseña sola no abre sesión: falta el código (segundo paso).
        if ("two_factor_required" in r)
          return r.two_factor_method
            ? { tipo: "dos_factores", metodo: r.two_factor_method }
            : { tipo: "dos_factores" };
        return { tipo: "ok", usuario: aUsuario(r) };
      } catch (err) {
        // Credenciales no válidas: respuesta neutra, sin decir si falló el correo o la contraseña.
        if (err instanceof ErrorFuente && ["no_autenticado", "validacion"].includes(err.codigo))
          return { tipo: "credenciales" };
        // Cualquier otro (p. ej. `demasiadas_peticiones`) lo trata la pantalla.
        throw err;
      }
    },

    async enviarCodigoCorreo() {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/login/2fa/email/send`,
        cuerpo: {},
        esquema: null,
      });
    },

    async completarDosFactores(entrada) {
      try {
        return aUsuario(
          await c.pedir({
            metodo: "POST",
            ruta: `${API}/auth/login/2fa`,
            cuerpo:
              "codigo" in entrada
                ? { code: entrada.codigo }
                : "codigoCorreo" in entrada
                  ? { email_code: entrada.codigoCorreo }
                  : { recovery_code: entrada.recuperacion },
            esquema: EsquemaYo,
          }),
        );
      } catch (err) {
        // Código incorrecto (422 invalid_code): null, para que la pantalla lo diga con su propio texto.
        if (err instanceof ErrorFuente && ["validacion", "no_autenticado"].includes(err.codigo))
          return null;
        throw err;
      }
    },

    async cerrarSesion() {
      await c.pedir({ metodo: "POST", ruta: `${API}/auth/logout`, esquema: null });
    },

    // Acceso con proveedores (BE-15): el navegador es quien viaja al proveedor y vuelve; aquí solo se pide la dirección.
    async proveedoresSociales() {
      const r = await c.pedir({
        metodo: "GET",
        ruta: `${API}/auth/social/providers`,
        esquema: EsquemaProveedoresSociales,
      });
      return r.providers;
    },
    async iniciarSocial(proveedor, intencion) {
      const r = await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/social/start`,
        cuerpo: { provider: proveedor, intent: intencion },
        esquema: EsquemaInicioSocial,
      });
      return r.url;
    },
    async identidadSocial() {
      try {
        const r = await c.pedir({
          metodo: "GET",
          ruta: `${API}/auth/social/identity`,
          esquema: EsquemaIdentidadSocial,
        });
        return { proveedor: r.provider, correo: r.email, correoVerificado: r.email_verified };
      } catch (err) {
        // Sin prueba vigente (nunca se pasó por el proveedor, o caducó): 404 → null.
        if (err instanceof ErrorFuente && err.codigo === "no_existe") return null;
        throw err;
      }
    },
  };

  /* ------------------------------ servidores ------------------------------ */
  const servidores: FuenteServidores = {
    async listar() {
      return (await todos(`${API}/servers`, EsquemaServidor)).map(aServidor);
    },
    async obtener(id) {
      return aServidor(
        await c.pedir({ metodo: "GET", ruta: `${API}/servers/${id}`, esquema: EsquemaServidor }),
      );
    },
    async editar(id, version, cambios) {
      return aServidor(
        await c.pedir({
          metodo: "PATCH",
          ruta: `${API}/servers/${id}`,
          version,
          cuerpo: {
            ...(cambios.nombre !== undefined ? { name: cambios.nombre } : {}),
            ...(cambios.categoria !== undefined ? { category: cambios.categoria } : {}),
            ...(cambios.tokenEmitidoEn !== undefined
              ? { token_issued_on: cambios.tokenEmitidoEn }
              : {}),
            ...(cambios.tokenValidoDias !== undefined
              ? { token_valid_days: cambios.tokenValidoDias }
              : {}),
            ...(cambios.tokenAvisoDias !== undefined
              ? { token_warning_days: cambios.tokenAvisoDias }
              : {}),
          },
          esquema: EsquemaServidor,
        }),
      );
    },
    async registrar(s) {
      // Reautenticación reciente: la contraseña se vuelve a pedir justo antes de dar de alta.
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/reauth`,
        cuerpo: { password: s.clave },
        esquema: null,
      });
      return aServidor(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/servers`,
          cuerpo: {
            origin: "platform",
            name: s.nombre,
            url: s.urlAdmin,
            token: s.tokenAdmin,
            category: s.categoria,
            ...(s.slug ? { slug: s.slug } : {}),
            ...(s.urlMcp !== undefined && s.tokenMcp !== undefined
              ? { mcp_url: s.urlMcp, mcp_token: s.tokenMcp }
              : {}),
            ...(s.tokenEmitidoEn ? { token_issued_on: s.tokenEmitidoEn } : {}),
            ...(s.tokenValidoDias !== undefined ? { token_valid_days: s.tokenValidoDias } : {}),
            ...(s.tokenAvisoDias != null ? { token_warning_days: s.tokenAvisoDias } : {}),
          },
          esquema: EsquemaServidor,
        }),
      );
    },
    async rotarCredenciales(id, s) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/reauth`,
        cuerpo: { password: s.clave },
        esquema: null,
      });
      return aServidor(
        await c.pedir({
          metodo: "PUT",
          ruta: `${API}/servers/${id}/credentials`,
          cuerpo: {
            ...(s.tokenAdmin !== undefined ? { admin_token: s.tokenAdmin } : {}),
            ...(s.tokenMcp !== undefined ? { mcp_token: s.tokenMcp } : {}),
          },
          esquema: EsquemaServidor,
        }),
      );
    },
    async impactoEliminar(id) {
      const r = await c.pedir({
        metodo: "GET",
        ruta: `${API}/servers/${id}/deletion-impact`,
        esquema: EsquemaImpactoEliminar,
      });
      return {
        pendientes: r.pending_approval,
        enCola: r.queued,
        tokensRevocados: r.tokens_revoked.map((t) => ({ id: t.id, nombre: t.name })),
        tokensRecortados: r.tokens_trimmed.map((t) => ({ id: t.id, nombre: t.name })),
      };
    },
    async eliminar(id, confirmarNombre) {
      const r = await c.pedir({
        metodo: "DELETE",
        ruta: `${API}/servers/${id}`,
        cuerpo: { confirm_name: confirmarNombre },
        esquema: EsquemaServidorEliminado,
      });
      return { tokensRevocados: r.tokens_revoked, tokensRecortados: r.tokens_trimmed };
    },
    async desconectar(id) {
      return aServidor(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/servers/${id}/disconnect`,
          cuerpo: {},
          esquema: EsquemaServidor,
        }),
      );
    },
    async conectar(id) {
      return aServidor(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/servers/${id}/connect`,
          cuerpo: {},
          esquema: EsquemaServidor,
        }),
      );
    },
    async politicaHerramientas(id) {
      const r = await c.pedir({
        metodo: "GET",
        ruta: `${API}/servers/${id}/tool-policy`,
        esquema: EsquemaPolitica,
      });
      return r.allowed;
    },
    async fijarPoliticaHerramientas(id, permitidas) {
      const r = await c.pedir({
        metodo: "PUT",
        ruta: `${API}/servers/${id}/tool-policy`,
        cuerpo: { allowed: permitidas },
        esquema: EsquemaPolitica,
      });
      return r.allowed;
    },
    async modulos(id, idioma) {
      const r = await c.pedir({
        metodo: "GET",
        ruta: `${API}/servers/${encodeURIComponent(id)}/modules?lang=${idioma}`,
        esquema: EsquemaModulos,
      });
      return r.modules.map(aModulo);
    },
    async guardarModulo(id, modulo, valores, idioma, caducidad) {
      return aModulo(
        await c.pedir({
          metodo: "PUT",
          ruta: `${API}/servers/${encodeURIComponent(id)}/modules/${encodeURIComponent(modulo)}?lang=${idioma}`,
          cuerpo: {
            fields: valores,
            ...(caducidad?.emitidoEn !== undefined ? { token_issued_on: caducidad.emitidoEn } : {}),
            ...(caducidad?.validoDias !== undefined
              ? { token_valid_days: caducidad.validoDias }
              : {}),
            ...(caducidad?.avisoDias !== undefined
              ? { token_warning_days: caducidad.avisoDias }
              : {}),
          },
          esquema: EsquemaModulo,
        }),
      );
    },
    async ejecutarAccionModulo(id, modulo, accion, valores, idioma) {
      const r = await c.pedir({
        metodo: "POST",
        ruta: `${API}/servers/${encodeURIComponent(id)}/modules/${encodeURIComponent(modulo)}/actions/${encodeURIComponent(accion)}?lang=${idioma}`,
        cuerpo: { fields: valores },
        esquema: EsquemaResultadoAccion,
      });
      return r.result;
    },
    async quitarModulo(id, modulo) {
      await c.pedir({
        metodo: "DELETE",
        ruta: `${API}/servers/${encodeURIComponent(id)}/modules/${encodeURIComponent(modulo)}`,
        esquema: null,
      });
    },
    async herramientas(id) {
      const r = await c.pedir({
        metodo: "GET",
        ruta: `${API}/servers/${id}/tools`,
        esquema: EsquemaHerramientas,
      });
      return r.items.map(aHerramienta);
    },
    async actividad(id, cursor) {
      return aActividad(
        await c.pedir({
          metodo: "GET",
          ruta: `${API}/servers/${id}/activity${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
          esquema: EsquemaActividad,
        }),
      );
    },
    async secciones() {
      return aSecciones(
        await c.pedir({ metodo: "GET", ruta: `${API}/sections`, esquema: EsquemaSecciones }),
      );
    },
    async resumenCola(id) {
      return aResumenCola(
        await c.pedir({
          metodo: "GET",
          ruta: `${API}/servers/${id}/queue-summary`,
          esquema: EsquemaResumenCola,
        }),
      );
    },
    async comprobar(id) {
      return aServidor(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/servers/${id}/health-check`,
          esquema: EsquemaServidor,
        }),
      );
    },
    async revisarCambios(id) {
      return aCambiosServidor(
        await c.pedir({
          metodo: "GET",
          ruta: `${API}/servers/${id}/reconfirmation`,
          esquema: EsquemaCambiosServidor,
        }),
      );
    },
    async listarExternosDePlataforma() {
      return aExternos(
        await c.pedir({
          metodo: "GET",
          ruta: `${API}/admin/external-servers`,
          esquema: EsquemaExternos,
        }),
      );
    },
    async desactivarExterno(id, desactivar, motivo) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/admin/external-servers/${id}/${desactivar ? "disable" : "enable"}`,
        cuerpo: motivo ? { reason: motivo } : {},
        esquema: null,
      });
    },
    async listarHostsBloqueados() {
      const r = await c.pedir({
        metodo: "GET",
        ruta: `${API}/admin/blocked-hosts`,
        esquema: EsquemaHostsBloqueados,
      });
      return r.items.map(aHostBloqueado);
    },
    async bloquearHost(host, motivo) {
      return aHostBloqueado(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/admin/blocked-hosts`,
          cuerpo: { host, ...(motivo ? { reason: motivo } : {}) },
          esquema: EsquemaHostBloqueado,
        }),
      );
    },
    async desbloquearHost(host) {
      await c.pedir({
        metodo: "DELETE",
        ruta: `${API}/admin/blocked-hosts/${encodeURIComponent(host)}`,
        esquema: null,
      });
    },
    async declaraciones() {
      return aDeclaraciones(
        await c.pedir({
          metodo: "GET",
          ruta: `${API}/trust-declarations`,
          esquema: EsquemaDeclaraciones,
        }),
      );
    },
    async exportarDeclaraciones() {
      return c.pedir({
        metodo: "GET",
        ruta: `${API}/trust-declarations/export`,
        esquema: z.unknown(),
      });
    },
    async reconfirmar(id, s) {
      // Igual que al añadir: primero se vuelve a pedir la contraseña y después se firma el texto que se mostró.
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/reauth`,
        cuerpo: { password: s.clave },
        esquema: null,
      });
      return aServidor(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/servers/${id}/reconfirm`,
          cuerpo: {
            trust_declaration: {
              accepted: true,
              version: VERSION_ACTUAL_DECLARACION,
              language: s.idioma,
              sha256: await huellaTextoNavegador(s.idioma),
            },
          },
          esquema: EsquemaServidor,
        }),
      );
    },
    async anadir(s) {
      // Declaración de confianza: primero se vuelve a pedir la contraseña (reautenticación) y después se da de alta.
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/reauth`,
        cuerpo: { password: s.confianza.clave },
        esquema: null,
      });
      return aServidor(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/servers`,
          cuerpo: {
            origin: "external",
            name: s.nombre,
            url: s.url,
            token: s.token,
            transport: "streamable-http",
            // El texto EXACTO que vio la persona (versión vigente + huella): el servidor lo comprueba con el suyo.
            trust_declaration: {
              accepted: s.confianza.aceptada,
              version: VERSION_ACTUAL_DECLARACION,
              language: s.confianza.idioma,
              sha256: await huellaTextoNavegador(s.confianza.idioma),
            },
          },
          idempotente: true,
          esquema: EsquemaServidor,
        }),
      );
    },
  };

  /* ------------------------------ bandeja ------------------------------ */
  let servidorBandeja: string | null = opciones.servidorBandejaId ?? null;
  /** Servidor cuya cola de aprobación se muestra (se descubre una vez y se recuerda). */
  async function sid(): Promise<string> {
    if (servidorBandeja) return servidorBandeja;
    const lista = await todos(`${API}/servers`, EsquemaServidor);
    const cola = lista.find((s) => s.type === "approval-queue");
    if (!cola) throw new ErrorFuente("no_existe");
    servidorBandeja = cola.id;
    return cola.id;
  }
  const ruta = async (id?: string, accion?: string) =>
    `${API}/servers/${await sid()}/posts${id ? `/${id}` : ""}${accion ? `/${accion}` : ""}`;
  /** Acciones de una publicación que solo llevan la versión (y devuelven la publicación actualizada). */
  const accionPost = async (id: string, version: number, accion: string, cuerpo: unknown = {}) =>
    aPublicacion(
      await c.pedir({
        metodo: "POST",
        ruta: await ruta(id, accion),
        cuerpo,
        version,
        esquema: EsquemaPost,
      }),
    );

  const bandeja: FuenteBandeja = {
    usarServidor(id) {
      servidorBandeja = id;
    },
    async listar() {
      const base = await ruta();
      // La papelera se pide aparte (por defecto el servidor no la incluye).
      const [activas, enPapelera] = await Promise.all([
        todos(base, EsquemaPost),
        todos(base, EsquemaPost, { trashed: "true" }),
      ]);
      return [...activas, ...enPapelera]
        .map(aPublicacion)
        .sort((a, b) => Date.parse(b.creadaEn) - Date.parse(a.creadaEn));
    },
    async obtener(id) {
      return aPublicacion(
        await c.pedir({ metodo: "GET", ruta: await ruta(id), esquema: EsquemaPost }),
      );
    },
    async editar(id, version, cambios) {
      return aPublicacion(
        await c.pedir({
          metodo: "PATCH",
          ruta: await ruta(id),
          version,
          cuerpo: {
            ...(cambios.texto !== undefined ? { caption: cambios.texto } : {}),
            ...(cambios.textoAlt !== undefined ? { alt_text: cambios.textoAlt } : {}),
            ...(cambios.publicarEn !== undefined ? { publish_at: cambios.publicarEn } : {}),
          },
          esquema: EsquemaPost,
        }),
      );
    },
    async aprobar(id, version, { ahora }) {
      return aPublicacion(
        await c.pedir({
          metodo: "POST",
          ruta: await ruta(id, "approve"),
          version,
          cuerpo: { publish_now: ahora },
          idempotente: true, // aprobar dos veces no debe publicar dos veces
          esquema: EsquemaPost,
        }),
      );
    },
    rechazar: (id, version, motivo) => accionPost(id, version, "reject", { reason: motivo }),
    deshacerAprobacion: (id, version) => accionPost(id, version, "unapprove"),
    reabrir: (id, version) => accionPost(id, version, "reopen"),
    reintentar: (id, version) => accionPost(id, version, "retry"),
    enviarAPapelera: (id, version) => accionPost(id, version, "trash"),
    restaurar: (id, version) => accionPost(id, version, "restore"),
    async eliminarDefinitivamente(id, version) {
      await c.pedir({ metodo: "DELETE", ruta: await ruta(id), version, esquema: null });
    },
    async vaciarPapelera() {
      const r = await c.pedir({
        metodo: "POST",
        ruta: `${API}/servers/${await sid()}/trash/empty`,
        cuerpo: {},
        esquema: EsquemaVaciado,
      });
      return r.deleted;
    },
    async avisos() {
      return aAvisos(
        await c.pedir({ metodo: "GET", ruta: `${API}/stats`, esquema: EsquemaEstadisticas }),
      );
    },

    /** Tiempo real por SSE (`GET /api/v1/events`). Devuelve la función que deja de escuchar. */
    suscribir(oyente) {
      return escucharCanal(EVENTOS, (tipo, datos) => {
        try {
          const r = EsquemaEventoPost.safeParse(JSON.parse(datos));
          // Un evento que no cumple el contrato se ignora (no se inventa nada).
          if (r.success) oyente(aEventoBandeja(tipo as EventoBandeja["tipo"], r.data));
        } catch {
          /* JSON roto: se ignora */
        }
      });
    },
  };

  /* ------------------------------ buzón de avisos (BE-9) ------------------------------ */
  const avisos: FuenteAvisos = {
    async listar() {
      const r = await c.pedir({ metodo: "GET", ruta: `${API}/notices`, esquema: EsquemaAvisos });
      return r.items.map(aAviso);
    },
    async marcarVistos() {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/notices/seen`,
        esquema: EsquemaAvisosVistos,
      });
    },
    async descartar(id) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/notices/${encodeURIComponent(id)}/dismiss`,
        esquema: EsquemaAvisoDescartado,
      });
    },
    /** Los avisos viajan por el MISMO canal que la bandeja (una sola conexión por pestaña). */
    suscribir(oyente) {
      return escucharCanal(AVISOS_EVENTOS, (tipo, datos) => {
        try {
          const json: unknown = JSON.parse(datos);
          if (tipo === "notice.resolved") {
            const r = EsquemaAvisoResuelto.safeParse(json);
            if (r.success) oyente({ tipo: "resuelto", id: r.data.id });
          } else {
            const r = EsquemaEventoAviso.safeParse(json);
            if (r.success) {
              oyente({
                tipo: tipo === "notice.created" ? "creado" : "actualizado",
                aviso: aAviso(r.data.notice),
              });
            }
          }
        } catch {
          /* JSON roto: se ignora */
        }
      });
    },
  };

  /* ------------------------------ tokens y catálogo ------------------------------ */
  const tokens: FuenteTokens = {
    async listar() {
      return (await todos(`${API}/gateway-tokens`, EsquemaToken)).map(aToken);
    },
    async crear(nombre, alcance, caducidad) {
      return aTokenCreado(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/gateway-tokens`,
          cuerpo: {
            name: nombre,
            scope: alcance,
            ...(caducidad?.dias != null ? { expires_in_days: caducidad.dias } : {}),
            ...(caducidad?.avisoDias != null ? { warn_days: caducidad.avisoDias } : {}),
          },
          idempotente: true, // el valor del token solo se ve una vez: un reintento no debe crear otro
          esquema: EsquemaTokenCreado,
        }),
      );
    },
    async revocar(id) {
      return aToken(
        await c.pedir({
          metodo: "DELETE",
          ruta: `${API}/gateway-tokens/${id}`,
          esquema: EsquemaToken,
        }),
      );
    },
    async borrar(id) {
      await c.pedir({
        metodo: "DELETE",
        ruta: `${API}/gateway-tokens/${id}/record`,
        esquema: null,
      });
    },
  };

  const catalogo: FuenteCatalogo = {
    async listar() {
      return aCatalogo(
        await c.pedir({ metodo: "GET", ruta: `${API}/catalog`, esquema: EsquemaCatalogo }),
      );
    },
    async activar(id, nombre = "") {
      const creado = await c.pedir({
        metodo: "POST",
        ruta: `${API}/catalog/${encodeURIComponent(id)}/activate`,
        cuerpo: { name: nombre },
        esquema: z.object({ id: z.string() }).passthrough(),
      });
      return { secciones: await catalogo.listar(), servidorId: creado.id };
    },
  };

  /* ------------------------------ administración ------------------------------ */
  const usuarios: FuenteUsuarios = {
    async listar() {
      return (await todos(`${API}/admin/users`, EsquemaUsuarioListado)).map(aUsuarioListado);
    },
    // PUT del rol de administrador con permisos y caducidad. Antes se reconfirma la contraseña (el servidor la gasta).
    async cambiarRol(id, cambio) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/reauth`,
        cuerpo: { password: cambio.clave },
        esquema: null,
      });
      return aUsuarioListado(
        await c.pedir({
          metodo: "PUT",
          ruta: `${API}/admin/users/${id}/admin-role`,
          cuerpo: { role: cambio.rol, permissions: cambio.permisos, expires_on: cambio.caduca },
          esquema: EsquemaUsuarioListado,
        }),
      );
    },

    async reiniciarDosFactores(id, clave) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/reauth`,
        cuerpo: { password: clave },
        esquema: null,
      });
      return aUsuarioListado(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/admin/users/${encodeURIComponent(id)}/2fa/reset`,
          cuerpo: {},
          esquema: EsquemaUsuarioListado,
        }),
      );
    },

    async registro(id) {
      const r = await c.pedir({
        metodo: "GET",
        ruta: `${API}/admin/users/${encodeURIComponent(id)}/activity`,
        esquema: EsquemaRegistroCuenta,
      });
      return r.entries.map((e) => ({
        id: e.id,
        en: e.at,
        accion: e.action,
        actor: e.actor,
        ip: e.ip,
        servidor: e.server,
        referencia: e.reference,
        detalles: e.details,
      }));
    },

    async ficha(id) {
      return aFichaUsuario(
        await c.pedir({
          metodo: "GET",
          ruta: `${API}/admin/users/${encodeURIComponent(id)}`,
          esquema: EsquemaFichaUsuario,
        }),
      );
    },

    async conservarMedida(id, motivo, nota) {
      await c.pedir({
        metodo: "PUT",
        ruta: `${API}/admin/measures/${encodeURIComponent(id)}/retention`,
        cuerpo: nota ? { reason: motivo, note: nota } : { reason: motivo },
        esquema: null,
      });
    },

    async soltarMedida(id) {
      await c.pedir({
        metodo: "DELETE",
        ruta: `${API}/admin/measures/${encodeURIComponent(id)}/retention`,
        esquema: null,
      });
    },

    async revisarSenal(id) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/admin/evasion-signals/${encodeURIComponent(id)}/review`,
        cuerpo: {},
        esquema: null,
      });
    },

    // Una medida: primero se reconfirma la contraseña (solo ella; el titular ya entró con 2FA) y después se aplica.
    // El servidor gasta esa confirmación con cada medida.
    async aplicarMedida(id, s) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/reauth`,
        cuerpo: { password: s.clave },
        esquema: null,
      });
      const nota = s.nota?.trim() ? { internal_note: s.nota.trim() } : {};
      const cuerpo =
        s.tipo === "suspend"
          ? { category: s.categoria, explanation: s.explicacion, ...nota }
          : s.tipo === "block"
            ? {
                category: s.categoria,
                explanation: s.explicacion,
                confirm_email: s.confirmarCorreo,
                ...nota,
              }
            : s.tipo === "reactivate"
              ? { outcome: s.resultado, explanation: s.explicacion, ...nota }
              : {
                  category: s.categoria,
                  confirm_email: s.confirmarCorreo,
                  evidence_considered: true,
                  irreversible: true,
                  ...nota,
                };
      const r = await c.pedir({
        metodo: "POST",
        ruta: `${API}/admin/users/${encodeURIComponent(id)}/${s.tipo}`,
        cuerpo,
        esquema: EsquemaResultadoMedida,
      });
      return {
        estado: r.deleted ? ("deleted" as const) : (r.status ?? "active"),
        avisos: r.warnings ?? 0,
        servidoresPendientes: r.servers_pending ?? 0,
        // Borrar no avisa (no hay a quién): no es un fallo.
        personaAvisada: r.deleted ? true : (r.notified ?? false),
      };
    },
  };

  const invitaciones: FuenteInvitaciones = {
    async listar() {
      return aListaInvitaciones(
        await c.pedir({
          metodo: "GET",
          ruta: `${API}/admin/invitations`,
          esquema: EsquemaListaInvitaciones,
        }),
      );
    },
    async crear(s) {
      return aInvitacionConCodigo(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/admin/invitations`,
          cuerpo: {
            email: s.correo,
            note: s.nota,
            days: s.dias,
            role: s.rol,
            permissions: s.permisos,
            role_expires_on: s.caducaRol,
          },
          idempotente: true, // el código solo se ve una vez
          esquema: EsquemaInvitacionConCodigo,
        }),
      );
    },
    async reenviar(id) {
      return aReenvio(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/admin/invitations/${id}/resend`,
          cuerpo: {},
          esquema: EsquemaReenvio,
        }),
      );
    },
    async regenerar(id) {
      return aInvitacionConCodigo(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/admin/invitations/${id}/regenerate-code`,
          cuerpo: {},
          esquema: EsquemaInvitacionConCodigo,
        }),
      );
    },
    async revocar(id) {
      return aInvitacion(
        (
          await c.pedir({
            metodo: "DELETE",
            ruta: `${API}/admin/invitations/${id}`,
            esquema: EsquemaInvitacionSola,
          })
        ).invitation,
      );
    },
    async borrar(id) {
      await c.pedir({
        metodo: "DELETE",
        ruta: `${API}/admin/invitations/${id}/permanent`,
        esquema: null,
      });
    },
    // BE-16 bis: primero se reconfirma la contraseña y después se levanta el bloqueo (el servidor gasta esa
    // confirmación con cada levantamiento).
    async desbloquearCorreo(correo, motivo, clave) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/reauth`,
        cuerpo: { password: clave },
        esquema: null,
      });
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/admin/blocked-emails/unblock`,
        cuerpo: { email: correo, reason: motivo },
        esquema: null,
      });
    },
  };

  const moderacion: FuenteModeracion = {
    async listar() {
      return (await todos(`${API}/admin/moderation/queue`, EsquemaCaso)).map(aCaso);
    },
    async resolver(id, decision, motivo) {
      return aCaso(
        await c.pedir({
          metodo: "POST",
          ruta: `${API}/admin/moderation/${id}/decision`,
          cuerpo: { decision: DECISION_A_API[decision], reason: motivo },
          esquema: EsquemaCaso,
        }),
      );
    },
  };

  /* ------------------------------ cuenta ------------------------------ */
  const yo = async () =>
    aEstadoCuenta(await c.pedir({ metodo: "GET", ruta: `${API}/me`, esquema: EsquemaYo }));
  /** Hace un cambio en la cuenta y devuelve el estado ya actualizado (se vuelve a leer `/me`). */
  const cambiar = async (
    metodo: "POST" | "PATCH" | "PUT" | "DELETE",
    ruta: string,
    cuerpo: unknown,
  ) => {
    await c.pedir({ metodo, ruta, cuerpo, esquema: null });
    return yo();
  };
  /** Gasta un enlace de correo (un solo uso): `true` si valía; `false` si no (neutro: desconocido, caducado o gastado). */
  const gastarEnlace = async (ruta: string, token: string): Promise<boolean> => {
    try {
      await c.pedir({ metodo: "POST", ruta, cuerpo: { token }, esquema: null });
      return true;
    } catch (err) {
      if (err instanceof ErrorFuente && ["validacion", "no_existe"].includes(err.codigo))
        return false;
      throw err;
    }
  };
  const cuenta: FuenteCuenta = {
    // «Descargar mis datos»: lo arma el servidor (nunca lleva secretos).
    async exportarMisDatos() {
      return c.pedir({ metodo: "GET", ruta: `${API}/me/export`, esquema: z.unknown() });
    },
    obtener: yo,
    cambiarCorreo: (nuevo, clave) =>
      cambiar("PATCH", `${API}/me`, { email: nuevo, password: clave }),
    cambiarPerfil: (cambios) =>
      cambiar("PUT", `${API}/me/profile`, {
        ...(cambios.nombre !== undefined && { name: cambios.nombre }),
        ...(cambios.nombreCompleto !== undefined && {
          full_name: cambios.nombreCompleto,
          identity_declaration: cambios.declaraIdentidad === true ? true : undefined,
        }),
        ...(cambios.avatar !== undefined && { avatar: cambios.avatar }),
      }),
    ponerCorreoRecuperacion: (correo) =>
      cambiar("PUT", `${API}/me/recovery-email`, { email: correo }),
    quitarCorreoRecuperacion: () => cambiar("DELETE", `${API}/me/recovery-email`, {}),
    async cambiarClave(actual, nueva, sesiones = "all") {
      const modo = sesiones === true ? "none" : sesiones === false ? "all" : sesiones;
      const cuerpo = {
        current_password: actual,
        new_password: nueva,
        keep_sessions: modo === "none",
        close_sessions: modo,
      };
      // Con `none` y `others` esta sesión sigue abierta: se relee la cuenta.
      if (modo !== "all") return cambiar("POST", `${API}/auth/password/change`, cuerpo);
      // Se cierran todas las sesiones: ya no hay sesión desde la que releer `/me`.
      await c.pedir({ metodo: "POST", ruta: `${API}/auth/password/change`, cuerpo, esquema: null });
      return null;
    },
    async iniciarDosFactores(clave) {
      const r = await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/2fa/start`,
        cuerpo: { password: clave },
        esquema: EsquemaInicio2FA,
      });
      return { secreto: r.secret, uriOtpauth: r.otpauth_uri };
    },
    async iniciarDosFactoresCorreo(clave) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/2fa/email/start`,
        cuerpo: { password: clave },
        esquema: null,
      });
    },
    async confirmarDosFactoresCorreo(codigo) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/2fa/email/confirm`,
        cuerpo: { code: codigo },
        esquema: null,
      });
      return yo();
    },
    async confirmarDosFactores(codigo) {
      const r = await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/2fa/confirm`,
        cuerpo: { code: codigo },
        esquema: EsquemaConfirmar2FA,
      });
      return { codigosRecuperacion: r.recovery_codes, estado: await yo() };
    },
    desactivarDosFactores: (clave) =>
      cambiar("POST", `${API}/auth/2fa/disable`, { password: clave }),
    anadirPasskey: (nombre) => cambiar("POST", `${API}/auth/passkeys`, { name: nombre }),
    quitarPasskey: (id) =>
      cambiar("DELETE", `${API}/auth/passkeys/${encodeURIComponent(id)}`, undefined),
    cerrarOtrasSesiones: () => cambiar("POST", `${API}/auth/logout-others`, {}),
    async cuentasVinculadas() {
      return aCuentasVinculadas(
        await c.pedir({
          metodo: "GET",
          ruta: `${API}/me/linked-accounts`,
          esquema: EsquemaCuentasVinculadas,
        }),
      );
    },
    async iniciarVinculo(proveedor, clave) {
      // Reautenticación reciente: la contraseña se vuelve a pedir justo antes de vincular.
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/reauth`,
        cuerpo: { password: clave },
        esquema: null,
      });
      const r = await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/social/start`,
        cuerpo: { provider: proveedor, intent: "link" },
        esquema: EsquemaInicioSocial,
      });
      return r.url;
    },
    async desvincular(proveedor, clave) {
      await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/reauth`,
        cuerpo: { password: clave },
        esquema: null,
      });
      await c.pedir({
        metodo: "DELETE",
        ruta: `${API}/me/linked-accounts/${encodeURIComponent(proveedor)}`,
        esquema: null,
      });
      return aCuentasVinculadas(
        await c.pedir({
          metodo: "GET",
          ruta: `${API}/me/linked-accounts`,
          esquema: EsquemaCuentasVinculadas,
        }),
      );
    },
    async actividad() {
      const r = await c.pedir({
        metodo: "GET",
        ruta: `${API}/me/security-activity`,
        esquema: EsquemaActividadPropia,
      });
      return r.entries.map((e) => ({ id: e.id, en: e.at, accion: e.action }));
    },
    reenviarVerificacion: async () => {
      const r = await c.pedir({
        metodo: "POST",
        ruta: `${API}/auth/verify-email/resend`,
        cuerpo: {},
        esquema: z.object({ delivered: z.boolean() }),
      });
      return { entregado: r.delivered };
    },
    cerrarSesion: (id) =>
      cambiar("DELETE", `${API}/me/sessions/${encodeURIComponent(id)}`, undefined),
    programarBaja: (clave) => cambiar("DELETE", `${API}/me`, { password: clave }),
    cancelarBaja: () => cambiar("POST", `${API}/me/cancel-deletion`, {}),
  };

  /* ------------------------------ formularios públicos ------------------------------ */
  /* ------------------------------ ajustes ------------------------------ */
  // (propuesta, doc 30) GET/PUT /me/settings {trash_retention_days}
  const ajustes: FuenteAjustes = {
    async registrarActividad() {
      await c.pedir({ metodo: "POST", ruta: `${API}/me/activity`, esquema: null });
    },
    async obtener() {
      return aAjustes(
        await c.pedir({ metodo: "GET", ruta: `${API}/me/settings`, esquema: EsquemaAjustes }),
      );
    },
    async guardar(cambios) {
      return aAjustes(
        await c.pedir({
          metodo: "PUT",
          ruta: `${API}/me/settings`,
          // Solo se envía lo que cambia (el servidor deja igual el resto).
          cuerpo: {
            ...(cambios.diasPapelera !== undefined && {
              trash_retention_days: cambios.diasPapelera,
            }),
            ...(cambios.idiomaNotificaciones !== undefined && {
              notification_language: cambios.idiomaNotificaciones,
            }),
            ...((cambios.avisos ||
              cambios.pantalla ||
              cambios.seguridad ||
              cambios.pausa ||
              cambios.aspecto ||
              cambios.accesibilidad ||
              cambios.bandeja ||
              cambios.tokens) && {
              preferences: {
                ...(cambios.tokens && {
                  tokens: {
                    ...(cambios.tokens.gatewayDias !== undefined && {
                      gateway_expiry_days: cambios.tokens.gatewayDias,
                    }),
                    ...(cambios.tokens.gatewayAvisoDias !== undefined && {
                      gateway_warn_days: cambios.tokens.gatewayAvisoDias,
                    }),
                    ...(cambios.tokens.instagramDias !== undefined && {
                      instagram_valid_days: cambios.tokens.instagramDias,
                    }),
                  },
                }),
                ...(cambios.bandeja && {
                  inbox: {
                    ...(cambios.bandeja.orden !== undefined && { sort: cambios.bandeja.orden }),
                    ...(cambios.bandeja.pestanaInicial !== undefined && {
                      initial_tab: cambios.bandeja.pestanaInicial,
                    }),
                    ...(cambios.bandeja.recordarServidor !== undefined && {
                      remember_server: cambios.bandeja.recordarServidor,
                    }),
                    ...(cambios.bandeja.servidorFavorito !== undefined && {
                      favorite_server: cambios.bandeja.servidorFavorito,
                    }),
                  },
                }),
                ...(cambios.accesibilidad && {
                  accessibility: {
                    ...(cambios.accesibilidad.reducirMovimiento !== undefined && {
                      reduce_motion: cambios.accesibilidad.reducirMovimiento,
                    }),
                    ...(cambios.accesibilidad.contrasteAlto !== undefined && {
                      high_contrast: cambios.accesibilidad.contrasteAlto,
                    }),
                    ...(cambios.accesibilidad.tamanoTexto !== undefined && {
                      text_size: cambios.accesibilidad.tamanoTexto,
                    }),
                    ...(cambios.accesibilidad.densidad !== undefined && {
                      density: cambios.accesibilidad.densidad,
                    }),
                  },
                }),
                ...(cambios.aspecto && {
                  appearance: {
                    ...(cambios.aspecto.tema !== undefined && { theme: cambios.aspecto.tema }),
                    ...(cambios.aspecto.idioma !== undefined && {
                      language: cambios.aspecto.idioma,
                    }),
                  },
                }),
                ...(cambios.pausa && {
                  pause: {
                    ...(cambios.pausa.activa !== undefined && { active: cambios.pausa.activa }),
                    ...(cambios.pausa.hasta !== undefined && { until: cambios.pausa.hasta }),
                  },
                }),
                ...(cambios.seguridad && {
                  security: {
                    ...(cambios.seguridad.cierreInactividadMin !== undefined && {
                      idle_timeout_minutes: cambios.seguridad.cierreInactividadMin,
                    }),
                    ...(cambios.seguridad.avisoDispositivoNuevo !== undefined && {
                      new_device_alert: cambios.seguridad.avisoDispositivoNuevo,
                    }),
                    ...(cambios.seguridad.sesionesAlCambiarClave !== undefined && {
                      password_change_sessions: cambios.seguridad.sesionesAlCambiarClave,
                    }),
                  },
                }),
                ...(cambios.pantalla && {
                  display: {
                    ...(cambios.pantalla.zonaHoraria !== undefined && {
                      time_zone: cambios.pantalla.zonaHoraria,
                    }),
                    ...(cambios.pantalla.formatoHora !== undefined && {
                      time_format: cambios.pantalla.formatoHora,
                    }),
                  },
                }),
                ...(cambios.avisos && {
                  notices: {
                    ...(cambios.avisos.silenciados !== undefined && {
                      muted_types: cambios.avisos.silenciados,
                    }),
                    ...(cambios.avisos.alertasToken !== undefined && {
                      token_alerts: cambios.avisos.alertasToken,
                    }),
                    ...(cambios.avisos.correoServidorCaido !== undefined && {
                      email_server_down: cambios.avisos.correoServidorCaido,
                    }),
                    ...(cambios.avisos.correoServidorCaidoServidores !== undefined && {
                      email_server_down_servers: cambios.avisos.correoServidorCaidoServidores,
                    }),
                    ...(cambios.avisos.correoFalloPublicacion !== undefined && {
                      publication_failed_email: cambios.avisos.correoFalloPublicacion,
                    }),
                  },
                }),
              },
            }),
            ...(cambios.confirmaciones && {
              confirmations: {
                ...(cambios.confirmaciones.revocarToken !== undefined && {
                  revoke_token: cambios.confirmaciones.revocarToken,
                }),
                ...(cambios.confirmaciones.revocarInvitacion !== undefined && {
                  revoke_invitation: cambios.confirmaciones.revocarInvitacion,
                }),
                ...(cambios.confirmaciones.enviarAPapelera !== undefined && {
                  trash: cambios.confirmaciones.enviarAPapelera,
                }),
                ...(cambios.confirmaciones.desconectarServidor !== undefined && {
                  disconnect_server: cambios.confirmaciones.desconectarServidor,
                }),
              },
            }),
          },
          esquema: EsquemaAjustes,
        }),
      );
    },
  };

  const bandejaDenuncias: FuenteBandejaDenuncias = {
    async listar() {
      return (
        await c.pedir({
          metodo: "GET",
          ruta: `${API}/admin/abuse-reports`,
          esquema: EsquemaListaDenunciasRecibidas,
        })
      ).items.map(aDenunciaRecibida);
    },
    async decidir(id, estado, decision) {
      const r = await c.pedir({
        metodo: "PATCH",
        ruta: `${API}/admin/abuse-reports/${encodeURIComponent(id)}`,
        cuerpo: decision ? { status: estado, decision } : { status: estado },
        esquema: EsquemaDecisionDenuncia,
      });
      return { denuncia: aDenunciaRecibida(r), avisado: r.notified };
    },
  };

  // Los formularios públicos hablan con el Worker de formularios (otro origen), no con el panel.
  const formularios = new ClienteApi({
    ...opciones,
    baseUrl: opciones.urlFormularios ?? "",
  });
  const sinFormularios = (opciones.urlFormularios ?? "") === "";

  const contacto: FuenteContacto = {
    async enviar(s) {
      if (sinFormularios) throw new ErrorFuente("servidor");
      // reCAPTCHA v3 (invisible): se pide el token justo antes de enviar; el Worker lo verifica.
      const captcha = opciones.obtenerTokenCaptcha
        ? await opciones.obtenerTokenCaptcha("contact")
        : undefined;
      return aAcuseContacto(
        await formularios.pedir({
          metodo: "POST",
          ruta: "/contact",
          externa: true,
          cuerpo: {
            type: s.tipo,
            subject: s.asunto,
            message: s.mensaje,
            email: s.correo,
            website: s.web,
            lang: s.idioma,
            ...(captcha !== undefined ? { captcha_token: captcha } : {}),
          },
          esquema: EsquemaAcuse,
        }),
      );
    },
  };

  const denuncias: FuenteDenuncias = {
    async enviar(s) {
      if (sinFormularios) throw new ErrorFuente("servidor");
      const captcha = opciones.obtenerTokenCaptcha
        ? await opciones.obtenerTokenCaptcha("abuse")
        : undefined;
      return aAcuseDenuncia(
        await formularios.pedir({
          metodo: "POST",
          ruta: "/abuse-reports",
          externa: true,
          cuerpo: {
            content: s.contenido,
            location: s.ubicacion,
            reason: s.motivo,
            name: s.nombre,
            email: s.correo,
            good_faith: s.buenaFe,
            child_abuse: s.abusoInfantil,
            lang: s.idioma,
            website: s.web,
            ...(captcha !== undefined ? { captcha_token: captcha } : {}),
          },
          esquema: EsquemaAcuse,
        }),
      );
    },
  };

  return {
    avisos,
    acceso,
    bandeja,
    servidores,
    tokens,
    catalogo,
    usuarios,
    invitaciones,
    bandejaDenuncias,
    moderacion,
    cuenta,
    contacto,
    denuncias,
    ajustes,
  };
}

/** Evita el aviso de «importada pero no usada» en tipos que solo sirven para documentar. */
export type { Publicacion };
