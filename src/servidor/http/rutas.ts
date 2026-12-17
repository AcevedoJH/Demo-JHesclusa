/**
 * Tabla de rutas de la API (relativas a `/api/v1`). Una sola fuente: los archivos de `src/app/api/`
 * y las pruebas usan esta misma tabla, así no puede haber una ruta sin probar ni al revés.
 */
import * as m from "./manejadores";
import * as cuenta from "./manejadoresCuenta";
import * as avisos from "./manejadoresAvisos";
import * as catalogo from "./manejadoresCatalogo";
import * as cola from "./manejadoresCola";
import * as control from "./manejadoresControlExternos";
import * as usuarios from "./manejadoresUsuarios";
import * as exportacion from "./manejadoresExportacion";
import * as actividadPropia from "./manejadoresActividadPropia";
import * as rolesAdmin from "./manejadoresRolesAdmin";
import * as reinicio2fa from "./manejadoresReinicio2fa";
import * as medidas from "./manejadoresMedidas";
import * as listaDenuncias from "./manejadoresDenuncias";
import * as formulariosInternos from "./manejadoresFormulariosInternos";
import * as retencion from "./manejadoresRetencion";
import * as declaraciones from "./manejadoresDeclaraciones";
import * as externos from "./manejadoresExternos";
import * as modulos from "./manejadoresModulos";
import * as gateway from "./manejadoresGateway";
import * as invitaciones from "./manejadoresInvitaciones";
import * as correosBloqueados from "./manejadoresCorreosBloqueados";
import * as baja from "./manejadoresBaja";
import * as registro from "./manejadoresRegistro";
import * as verificacion from "./manejadoresVerificacionCorreo";
import * as recuperacion from "./manejadoresRecuperacion";
import * as cambioCorreo from "./manejadoresCambioCorreo";
import * as correoRecuperacion from "./manejadoresCorreoRecuperacion";
import * as perfil from "./manejadoresPerfil";
import * as social from "./manejadoresSocial";
import * as secciones from "./manejadoresSecciones";
import * as servidores from "./manejadoresServidores";
import * as tokens from "./manejadoresTokens";
import type { Manejador } from "./enrutador";

export const RUTAS = {
  "GET /csrf": m.csrf,
  "POST /auth/login": m.login,
  "POST /auth/invitation/validate": registro.invitacionValidar,
  "POST /auth/register": registro.registrar,
  "GET /auth/social/providers": social.socialProveedores,
  "POST /auth/social/start": social.socialIniciar,
  "GET /auth/social/callback/:proveedor": social.socialRetorno,
  "GET /auth/social/identity": social.socialIdentidad,
  "GET /me/linked-accounts": social.vinculadasListar,
  "DELETE /me/linked-accounts/:proveedor": social.vinculadasQuitar,
  "POST /auth/verify-email": verificacion.verificarCorreo,
  "POST /auth/verify-email/resend": verificacion.reenviarVerificacion,
  "POST /auth/login/2fa": m.loginDosFactores,
  "POST /auth/login/2fa/email/send": m.loginCodigoCorreo,
  "POST /auth/logout": m.logout,
  "GET /me": m.yo,
  "PATCH /me": cambioCorreo.cambioCorreoPedir,
  "DELETE /me": baja.bajaSolicitar,
  "PUT /me/profile": perfil.perfilGuardar,
  "PUT /me/recovery-email": correoRecuperacion.correoRecuperacionPoner,
  "DELETE /me/recovery-email": correoRecuperacion.correoRecuperacionQuitar,
  "POST /auth/recovery-email/confirm": correoRecuperacion.correoRecuperacionConfirmar,
  "POST /auth/email-change/confirm": cambioCorreo.cambioCorreoConfirmar,
  "POST /auth/email-change/revert": cambioCorreo.cambioCorreoRevertir,
  "POST /me/cancel-deletion": baja.bajaCancelar,
  "POST /auth/2fa/start": m.dosFactoresIniciar,
  "POST /auth/2fa/confirm": m.dosFactoresConfirmar,
  "POST /auth/2fa/email/start": m.dosFactoresCorreoIniciar,
  "POST /auth/2fa/email/confirm": m.dosFactoresCorreoConfirmar,
  "POST /auth/2fa/disable": m.dosFactoresDesactivar,
  "POST /auth/password/change": m.cambiarClave,
  "POST /auth/password/forgot": recuperacion.recuperarSolicitar,
  "POST /auth/password/reset": recuperacion.recuperarCambiar,
  "POST /auth/logout-others": m.cerrarOtrasSesiones,
  "DELETE /me/sessions/:id": m.cerrarSesion,
  "GET /me/settings": m.ajustesObtener,
  "PUT /me/settings": m.ajustesGuardar,
  "POST /me/activity": m.actividadRegistrar,
  "POST /auth/reauth": m.reautenticar,
  "GET /account/status": cuenta.cuentaEstado,
  "POST /account/statement": cuenta.cuentaDeclaracion,
  "GET /sections": secciones.seccionesListar,
  "GET /catalog": catalogo.catalogoListar,
  "POST /catalog/:id/activate": catalogo.catalogoActivar,
  "GET /notices": avisos.avisosListar,
  "POST /notices/seen": avisos.avisosMarcarVistos,
  "POST /notices/:id/dismiss": avisos.avisoDescartar,
  "GET /servers": servidores.servidoresListar,
  "POST /servers": servidores.servidorAnadir,
  "GET /servers/:sid": servidores.servidorObtener,
  "PATCH /servers/:sid": servidores.servidorEditar,
  "DELETE /servers/:sid": servidores.servidorEliminar,
  "GET /servers/:sid/deletion-impact": servidores.servidorImpactoEliminar,
  "POST /servers/:sid/health-check": servidores.servidorComprobar,
  "GET /servers/:sid/tools": servidores.servidorHerramientas,
  "GET /servers/:sid/queue-summary": servidores.servidorResumenCola,
  "PUT /servers/:sid/credentials": servidores.servidorRotarCredenciales,
  "POST /servers/:sid/disconnect": servidores.servidorDesconectar,
  "POST /servers/:sid/connect": servidores.servidorConectar,
  "GET /servers/:sid/modules": modulos.modulosListar,
  "PUT /servers/:sid/modules/:mid": modulos.moduloGuardar,
  "DELETE /servers/:sid/modules/:mid": modulos.moduloQuitar,
  "POST /servers/:sid/modules/:mid/actions/:aid": modulos.moduloAccion,
  "GET /servers/:sid/reconfirmation": externos.servidorRevisarCambios,
  "POST /servers/:sid/reconfirm": externos.servidorReconfirmar,
  "GET /admin/users": usuarios.usuariosListar,
  "GET /admin/users/:id": usuarios.usuarioObtener,
  "GET /admin/users/:id/activity": usuarios.usuarioRegistro,
  "PUT /admin/users/:id/admin-role": rolesAdmin.rolAdminCambiar,
  "POST /admin/users/:id/2fa/reset": reinicio2fa.dosFactoresReiniciar,
  "POST /admin/evasion-signals/:id/review": usuarios.senalRevisar,
  "GET /admin/abuse-reports": listaDenuncias.denunciasListar,
  "PATCH /admin/abuse-reports/:id": listaDenuncias.denunciaDecidir,
  "POST /internal/forms": formulariosInternos.formularioInterno,
  "PUT /admin/measures/:id/retention": retencion.medidaConservar,
  "DELETE /admin/measures/:id/retention": retencion.medidaSoltar,
  "POST /admin/users/:id/suspend": medidas.cuentaSuspender,
  "POST /admin/users/:id/reactivate": medidas.cuentaReactivar,
  "POST /admin/users/:id/block": medidas.cuentaBloquear,
  "POST /admin/users/:id/delete": medidas.cuentaBorrar,
  "GET /admin/invitations": invitaciones.invitacionesListar,
  "POST /admin/invitations": invitaciones.invitacionCrear,
  "POST /admin/invitations/:id/resend": invitaciones.invitacionReenviar,
  "POST /admin/invitations/:id/regenerate-code": invitaciones.invitacionRegenerarCodigo,
  "DELETE /admin/invitations/:id": invitaciones.invitacionRevocar,
  "DELETE /admin/invitations/:id/permanent": invitaciones.invitacionBorrar,
  // BE-16 bis: SOLO el titular (no hay permiso delegable que lo abra).
  "POST /admin/blocked-emails/unblock": correosBloqueados.correoDesbloquear,
  "GET /admin/external-servers": control.externosListar,
  "POST /admin/external-servers/:sid/disable": control.externoDesactivar,
  "POST /admin/external-servers/:sid/enable": control.externoActivar,
  "GET /admin/blocked-hosts": control.hostsListar,
  "POST /admin/blocked-hosts": control.hostBloquear,
  "DELETE /admin/blocked-hosts/:host": control.hostDesbloquear,
  "GET /trust-declarations": declaraciones.declaracionesListar,
  "GET /me/export": exportacion.miExportacion,
  "GET /me/security-activity": actividadPropia.actividadPropia,
  "GET /trust-declarations/export": declaraciones.declaracionesExportar,
  "GET /stats": cola.estadisticas,
  "GET /events": cola.eventos,
  "GET /servers/:sid/posts": cola.postsListar,
  "GET /servers/:sid/posts/:id": cola.postObtener,
  "PATCH /servers/:sid/posts/:id": cola.postEditar,
  "DELETE /servers/:sid/posts/:id": cola.postEliminar,
  "POST /servers/:sid/posts/:id/approve": cola.postAprobar,
  "POST /servers/:sid/posts/:id/reject": cola.postRechazar,
  "POST /servers/:sid/posts/:id/unapprove": cola.postDeshacerAprobacion,
  "POST /servers/:sid/posts/:id/reopen": cola.postReabrir,
  "POST /servers/:sid/posts/:id/retry": cola.postReintentar,
  "POST /servers/:sid/posts/:id/trash": cola.postEnviarAPapelera,
  "POST /servers/:sid/posts/:id/restore": cola.postRestaurar,
  "POST /servers/:sid/trash/empty": cola.papeleraVaciar,
  "GET /servers/:sid/tool-policy": gateway.politicaObtener,
  "PUT /servers/:sid/tool-policy": gateway.politicaGuardar,
  "GET /servers/:sid/activity": gateway.actividadListar,
  "GET /gateway-tokens": tokens.tokensListar,
  "POST /gateway-tokens": tokens.tokenCrear,
  "DELETE /gateway-tokens/:id": tokens.tokenRevocar,
  "DELETE /gateway-tokens/:id/record": tokens.tokenBorrar,
} as const satisfies Record<string, Manejador>;

export type ClaveRuta = keyof typeof RUTAS;
