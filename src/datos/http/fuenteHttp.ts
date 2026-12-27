/**
 * "HTTP" DATA SOURCE: it fulfils the same contract (`FuenteDatos`) as the sample source, but
 * talks to the panel's API through the Zod-validated client. The screens do not
 * change: only who answers is swapped (see `seleccion.ts`).
 *
 * Each method states the route it uses.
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
  FuenteOauth,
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

/** The minimum we use of an `EventSource` (so it can be replaced in tests). */
export interface EventSourceLike {
  addEventListener(tipo: string, oyente: (e: { data: string }) => void): void;
  close(): void;
}

export interface OpcionesFuenteHttp extends OpcionesCliente {
  /** MCP server whose inbox is shown. If not given, the first one of type `approval-queue`. */
  servidorBandejaId?: string;
  /**
   * Address of the Forms Worker, without a trailing slash. Public forms (contact and reports) go
   * there and NOT to the panel. Without it, sending a form fails with `servidor` (there is nowhere to send it).
   */
  urlFormularios?: string;
  /** reCAPTCHA v3 token for the contact form (requested right before sending). */
  obtenerTokenCaptcha?: (accion: string) => Promise<string | undefined>;
  /** Opens the real-time channel (SSE). By default, the browser's `EventSource`. */
  crearEventSource?: (url: string) => EventSourceLike;
}

/** SSE event types the inbox listens to. */
const EVENTOS: EventoBandeja["tipo"][] = [
  "job.created",
  "job.updated",
  "job.status_changed",
  "job.deleted",
];
/** Notice-inbox events that travel over the same channel. */
const AVISOS_EVENTOS = ["notice.created", "notice.updated", "notice.resolved"];
/** Cap on pages followed in a list (avoids loops if the server always returned a cursor). */
const MAX_PAGINAS = 50;

export function crearFuenteDatosHttp(opciones: OpcionesFuenteHttp = {}): FuenteDatos {
  const c = new ClienteApi(opciones);

  /**
   * SHARED REAL-TIME CHANNEL. The inbox and the notice inbox listen to the same SSE connection
   * (`GET /api/v1/events`): it opens when the first listener arrives and closes when the last one leaves, so a tab
   * never uses more than one connection (the server limits connections per person).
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

  /** Follows the cursor until all the elements of a paginated list are gathered. */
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

  /* ------------------------------ sign-in ------------------------------ */
  const acceso: FuenteAcceso = {
    // POST with the token in the body: so it does not end up in the history or in logs.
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
        // Invalid, expired or used invitation: a single neutral result.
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
        // Invalid, expired or spent link: a single neutral result (422 invalid_token → validation).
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
        // Invalid, expired or spent link: a single neutral result (422 invalid_token → validation).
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
        // No session is not a failure: it means "nobody has signed in".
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
        // With 2FA enabled the password alone opens no session: the code is missing (second step).
        if ("two_factor_required" in r)
          return r.two_factor_method
            ? { tipo: "dos_factores", metodo: r.two_factor_method }
            : { tipo: "dos_factores" };
        return { tipo: "ok", usuario: aUsuario(r) };
      } catch (err) {
        // Invalid credentials: neutral response, without saying whether the email or the password failed.
        if (err instanceof ErrorFuente && ["no_autenticado", "validacion"].includes(err.codigo))
          return { tipo: "credenciales" };
        // Anything else (e.g. `demasiadas_peticiones`) is handled by the screen.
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
        // Wrong code (422 invalid_code): null, so the screen says it with its own text.
        if (err instanceof ErrorFuente && ["validacion", "no_autenticado"].includes(err.codigo))
          return null;
        throw err;
      }
    },

    async cerrarSesion() {
      await c.pedir({ metodo: "POST", ruta: `${API}/auth/logout`, esquema: null });
    },

    // Sign-in with providers: the browser is the one that travels to the provider and returns; here only the address is requested.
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
        // No valid proof (never went through the provider, or it expired): 404 → null.
        if (err instanceof ErrorFuente && err.codigo === "no_existe") return null;
        throw err;
      }
    },
  };

  /* ------------------------------ servers ------------------------------ */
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
      // Recent re-authentication: the password is asked again right before registering.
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
      // As when adding: first the password is asked again and then the text that was shown is signed.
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
      // Trust declaration: first the password is asked again (re-authentication) and then the server is registered.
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
            // The EXACT text the person saw (current version + fingerprint): the server checks it against its own.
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

  /* ------------------------------ inbox ------------------------------ */
  let servidorBandeja: string | null = opciones.servidorBandejaId ?? null;
  /** Server whose approval queue is shown (discovered once and remembered). */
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
  /** Actions on a publication that only carry the version (and return the updated publication). */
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
      // The trash is requested separately (by default the server does not include it).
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
          idempotente: true, // approving twice must not publish twice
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

    /** Real time over SSE (`GET /api/v1/events`). Returns the function that stops listening. */
    suscribir(oyente) {
      return escucharCanal(EVENTOS, (tipo, datos) => {
        try {
          const r = EsquemaEventoPost.safeParse(JSON.parse(datos));
          // An event that breaks the contract is ignored (nothing is invented).
          if (r.success) oyente(aEventoBandeja(tipo as EventoBandeja["tipo"], r.data));
        } catch {
          /* broken JSON: ignored */
        }
      });
    },
  };

  /* ------------------------------ notice inbox ------------------------------ */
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
    /** Notices travel over the SAME channel as the inbox (a single connection per tab). */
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
          /* broken JSON: ignored */
        }
      });
    },
  };

  /* ------------------------------ tokens and catalogue ------------------------------ */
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
          idempotente: true, // the token's value is only seen once: a retry must not create another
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

  /* ------------------------------ OAuth connections ------------------------------ */
  // The server in this repository has no OAuth server: the sections that depend on it stay hidden.
  // Their screens can be seen with the sample data source.
  const noDisponible = () => Promise.reject(new ErrorFuente("no_existe"));
  const oauth: FuenteOauth = {
    ver: noDisponible,
    decidir: noDisponible,
    conexiones: () => Promise.resolve({ activo: false, items: [] }),
    revocar: noDisponible,
    borrar: noDisponible,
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

  /* ------------------------------ administration ------------------------------ */
  const usuarios: FuenteUsuarios = {
    async listar() {
      return (await todos(`${API}/admin/users`, EsquemaUsuarioListado)).map(aUsuarioListado);
    },
    // PUT of the administrator role with permissions and expiry. The password is re-confirmed first (the server spends it).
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
          cuerpo: { role: cambio.rol, permissions: cambio.permisos, expires_at: cambio.caduca },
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

    // A measure: the password is re-confirmed first (only it; the owner already signed in with 2FA) and then it is applied.
    // The server spends that confirmation with each measure.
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
        // Deleting does not notify (there is nobody to): it is not a failure.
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
            role_expires_at: s.caducaRol,
          },
          idempotente: true, // the code is only seen once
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
    // The password is re-confirmed first and then the block is lifted (the server spends that
    // confirmation with each lifting).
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

  /* ------------------------------ account ------------------------------ */
  const yo = async () =>
    aEstadoCuenta(await c.pedir({ metodo: "GET", ruta: `${API}/me`, esquema: EsquemaYo }));
  /** Makes a change on the account and returns the already updated state (`/me` is read again). */
  const cambiar = async (
    metodo: "POST" | "PATCH" | "PUT" | "DELETE",
    ruta: string,
    cuerpo: unknown,
  ) => {
    await c.pedir({ metodo, ruta, cuerpo, esquema: null });
    return yo();
  };
  /** Spends an email link (single use): `true` if it was valid; `false` if not (neutral: unknown, expired or spent). */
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
    // "Download my data": built by the server (it never carries secrets).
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
      // With `none` and `others` this session stays open: the account is read again.
      if (modo !== "all") return cambiar("POST", `${API}/auth/password/change`, cuerpo);
      // All sessions are closed: there is no session left to re-read `/me` from.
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
      // Recent re-authentication: the password is asked again right before linking.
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

  /* ------------------------------ public forms ------------------------------ */
  /* ------------------------------ settings ------------------------------ */
  // GET/PUT /me/settings {trash_retention_days}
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
          // Only what changes is sent (the server leaves the rest as it is).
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

  // Public forms talk to the Forms Worker (another origin), not to the panel.
  const formularios = new ClienteApi({
    ...opciones,
    baseUrl: opciones.urlFormularios ?? "",
  });
  const sinFormularios = (opciones.urlFormularios ?? "") === "";

  const contacto: FuenteContacto = {
    async enviar(s) {
      if (sinFormularios) throw new ErrorFuente("servidor");
      // reCAPTCHA v3 (invisible): the token is requested right before sending; the Worker verifies it.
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
    oauth,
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

/** Avoids the "imported but unused" warning on types that only serve to document. */
export type { Publicacion };
