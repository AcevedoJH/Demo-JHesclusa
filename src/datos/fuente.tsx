"use client";

/**
 * The interface's "data source": the CONTRACT any data origin must fulfil.
 * Today there is one sample implementation (mock). The other one calls the API
 * and the screens do NOT change: only what is plugged in here is swapped.
 */
import { createContext, useContext, type ReactNode } from "react";
import type {
  AlcanceOauth,
  ConexionOauth,
  ConsentimientoOauth,
  CuentasVinculadas,
  IdentidadSocial,
  ProveedorSocial,
  CambiosPerfil,
  CambiosServidor,
  ExternoDePlataforma,
  HostBloqueado,
  ModuloServidor,
  ValoresModulo,
  DeclaracionFirmada,
  AjustesUsuario,
  CodigoDosFactores,
  ResultadoInicioSesion,
  CambiosAjustes,
  AcuseContacto,
  AcuseDenuncia,
  AvisoBuzon,
  AvisosBandeja,
  EventoAvisos,
  CambioRol,
  CategoriaServidor,
  CambiosPublicacion,
  CasoModeracion,
  DecisionCaso,
  DeclaracionUsuario,
  EstadoCuenta,
  DenunciaRecibida,
  EstadoCuentaSuspendida,
  ResultadoDecisionDenuncia,
  MotivoConservacion,
  EventoBandeja,
  HerramientaMcp,
  PaginaActividad,
  ResumenCola,
  SeccionServidores,
  SolicitudRotarCredenciales,
  ImpactoEliminarServidor,
  InicioDosFactores,
  Invitacion,
  InvitacionConCodigo,
  ListaInvitaciones,
  Publicacion,
  ResultadoEliminarServidor,
  ResultadoRegistro,
  SeccionCatalogo,
  ServidorMcp,
  SolicitudContacto,
  SolicitudDenuncia,
  SolicitudInvitacion,
  SolicitudRegistro,
  ResultadoReenvio,
  SolicitudReconfirmar,
  SolicitudServidor,
  SolicitudServidorPropio,
  TokenCreado,
  TokenGateway,
  CaducidadInstagram,
  CaducidadNuevoToken,
  Usuario,
  UsuarioListado,
  ActividadCuentaEntrada,
  ModoSesionesClave,
  EntradaRegistro,
  FichaUsuario,
  SolicitudMedida,
  ResultadoMedida,
} from "./tipos";
import { crearFuenteDatos } from "./seleccion";

/** Sign-in and account operations (sign-up, invitation, suspended account). */
export interface FuenteAcceso {
  /** If the invitation token is valid, returns the invited email; otherwise null (without further detail). */
  consultarInvitacion(token: string): Promise<{ correo: string } | null>;
  /**
   * Spends the verification email's link. `true` = verified; `false` = unknown, expired or already
   * used link (a single neutral result).
   */
  verificarCorreo(token: string): Promise<boolean>;
  /**
   * "I forgot my password": asks for the link by email. It ALWAYS ends the same way (whether or not the account exists); the only thing that
   * can fail is `demasiadas_peticiones` (per-IP limit).
   */
  solicitarRecuperacion(correo: string): Promise<void>;
  /** Spends the NEW email's link and applies the email change. `false` = unknown, expired or already used. */
  confirmarCambioCorreo(token: string): Promise<boolean>;
  /** Confirms the recovery email with the link that arrived there (single use). */
  confirmarCorreoRecuperacion(token: string): Promise<boolean>;
  /** Spends the OLD email's link (7 days) and undoes the change; closes all sessions. `false` = not valid. */
  revertirCambioCorreo(token: string): Promise<boolean>;
  /** Spends the recovery link and sets the new password. `false` = unknown, expired or already used link. */
  restablecerClave(token: string, nuevaClave: string, mantenerSesiones?: boolean): Promise<boolean>;
  /** Creates the account. The server ALWAYS repeats all the checks. */
  registrar(solicitud: SolicitudRegistro): Promise<ResultadoRegistro>;
  /** State of the signed-in person's suspended account (notice 1, 2 or 3). */
  estadoCuentaSuspendida(): Promise<EstadoCuentaSuspendida>;
  /** Sends the user's statement for the human review. */
  enviarDeclaracion(declaracion: DeclaracionUsuario): Promise<void>;
  /** Signed-in person, or null if there is none. */
  obtenerSesion(): Promise<Usuario | null>;
  /**
   * First sign-in step. Returns `ok` (with the person), `dos_factores` (the code is missing) or
   * `credenciales` (invalid, without further detail). Error: `demasiadas_peticiones` (attempt limit).
   */
  iniciarSesion(correo: string, clave: string): Promise<ResultadoInicioSesion>;
  /** Second step (after `dos_factores`): returns the person, or null if the code is not valid. */
  completarDosFactores(codigo: CodigoDosFactores): Promise<Usuario | null>;
  /** Sends the second-step code to the email (only for whoever chose email as their second factor). */
  enviarCodigoCorreo(): Promise<void>;
  /** Closes the session. */
  cerrarSesion(): Promise<void>;
  /** Providers one can sign in with now (those the server has configured). With none: empty list. */
  proveedoresSociales(): Promise<ProveedorSocial[]>;
  /**
   * Starts sign-in or sign-up with a provider: returns the provider's address the browser must be
   * taken to. Errors: `no_existe` (provider not active) and `demasiadas_peticiones`.
   */
  iniciarSocial(proveedor: ProveedorSocial, intencion: "login" | "register"): Promise<string>;
  /** After returning from the provider to sign up: what it proved (fixed email), or `null` if there is no valid proof. */
  identidadSocial(): Promise<IdentidadSocial | null>;
}

/**
 * Approval inbox: the publications the agent proposes and a person's actions.
 * Each operation that modifies states the `version` the person saw; if it already changed, it fails with
 * ErrorFuente("version"). Errors are always ErrorFuente (see errores.ts).
 */
export interface FuenteBandeja {
  /** All publications (most recent first). */
  listar(): Promise<Publicacion[]>;
  /** One publication by id (to reload it after a conflict). */
  obtener(id: string): Promise<Publicacion>;
  editar(id: string, version: number, cambios: CambiosPublicacion): Promise<Publicacion>;
  /** Approves; with `ahora` it is published immediately. */
  aprobar(id: string, version: number, opciones: { ahora: boolean }): Promise<Publicacion>;
  rechazar(id: string, version: number, motivo: string): Promise<Publicacion>;
  /**
   * REOPENS a rejection: a rejected publication goes back to "pending_approval" (without the reason) in case it was
   * rejected by mistake. Only valid from "rejected" and outside the trash → otherwise, "estado" error.
   */
  reabrir(id: string, version: number): Promise<Publicacion>;
  /**
   * RETRIES a failure: a "failed" publication goes back to "pending_approval" (without the error) so the person
   * decides again. It does NOT publish anything. Only valid from "failed" and outside the trash → otherwise, "estado" error.
   */
  reintentar(id: string, version: number): Promise<Publicacion>;
  /**
   * UNDOES an approval: an approved publication still queued ("pending") goes back to
   * "pending_approval" so it can be corrected. If it is already being published → "estado" error.
   */
  deshacerAprobacion(id: string, version: number): Promise<Publicacion>;
  /**
   * Sends a publication to the TRASH (it is not deleted: it can be restored). Valid for pending ones,
   * queued ones (it leaves the queue: it will not be published), rejected, failed and published ones (this only
   * removes it from the panel, it does NOT delete it from Instagram). If it is already being published → "estado" error.
   */
  enviarAPapelera(id: string, version: number): Promise<Publicacion>;
  /**
   * Takes a publication out of the trash. If it was QUEUED it returns as "pending approval"
   * (it must be approved again: its date may have passed); otherwise it recovers its state.
   */
  restaurar(id: string, version: number): Promise<Publicacion>;
  /** Deletes a publication from the trash FOR GOOD (if it is not in the trash → "estado" error). */
  eliminarDefinitivamente(id: string, version: number): Promise<void>;
  /** Deletes for good everything in the trash; returns how many publications there were. */
  vaciarPapelera(): Promise<number>;
  avisos(): Promise<AvisosBandeja>;
  /**
   * Chooses the server with a queue whose inbox is shown (server selector). All following operations
   * (list, edit, approve…) go to that server. It is synchronous: it only remembers the id.
   */
  usarServidor(id: string): void;
  /** Subscribes to real-time changes. Returns the function to cancel. */
  suscribir(oyente: (evento: EventoBandeja) => void): () => void;
  /** Sample source only: actions to try difficult cases in demo mode. */
  demo?: {
    /** Simulates that ANOTHER person changed the publication (causes a version conflict). */
    simularCambioAjeno(id: string): void;
    /** Simulates the agent proposing a new publication. */
    simularNuevaPropuesta(): void;
  };
}

/** Registered MCP servers: list, tools, health check and registering external servers. */
export interface FuenteServidores {
  listar(): Promise<ServidorMcp[]>;
  /** Menu sections by category: only with connected servers, with selector and counters. */
  secciones(): Promise<SeccionServidores[]>;
  /**
   * Modules of a MULTIPURPOSE server with their schema, in the requested language. Secrets only say whether they are stored.
   * Errors: `no_existe` (not multipurpose or not theirs), `estado` (disconnected), `servidor` (the MCP does not answer).
   */
  modulos(id: string, idioma: "es" | "en"): Promise<ModuloServidor[]>;
  /** Activates or updates a module. Errors: `validacion` (with the field and the reason), `no_existe`, `servidor`. */
  guardarModulo(
    id: string,
    modulo: string,
    valores: ValoresModulo,
    idioma: "es" | "en",
    /** Instagram module only: its token's expiry (issue date, "valid for" and warning). */
    caducidad?: CaducidadInstagram,
  ): Promise<ModuloServidor>;
  /**
   * Configuration help for a field (e.g. "Detect my chat"): it saves NOTHING; it returns a result to
   * fill in the field. Errors: `validacion` (with the field and the reason), `no_existe`, `servidor`.
   */
  ejecutarAccionModulo(
    id: string,
    modulo: string,
    accion: string,
    valores: ValoresModulo,
    idioma: "es" | "en",
  ): Promise<Record<string, string>>;
  /** Deactivates a module and deletes its credentials. */
  quitarModulo(id: string, modulo: string): Promise<void>;
  /** One server by id (with its version, to edit it). */
  obtener(id: string): Promise<ServidorMcp>;
  /**
   * Changes the name and/or the category. `version` is the one the person saw: if the server already changed,
   * it fails with ErrorFuente("version") (optimistic concurrency).
   */
  editar(
    id: string,
    version: number,
    cambios: {
      nombre?: string;
      categoria?: CategoriaServidor;
      /** Date (YYYY-MM-DD) the Instagram token was issued; `null` deletes it. */
      tokenEmitidoEn?: string | null;
      /** "Valid for" (days) and warning lead time (3, 7, 14 or 30; `null` = no warning). */
      tokenValidoDias?: number;
      tokenAvisoDias?: number | null;
    },
  ): Promise<ServidorMcp>;
  /**
   * Registers one of the platform's OWN servers (owner only, with 2FA): first the password is re-confirmed and
   * then the server is checked before being saved. Failures: ErrorFuente("clave") if the password is not valid,
   * ("servidor_no_valido") if it does not respond / rejects its token / has no queue (with `detalle.campo` and `detalle.motivo`),
   * ("validacion") if a value is wrong, ("estado") if the name already exists, ("limite") if there are too many.
   */
  registrar(solicitud: SolicitudServidorPropio): Promise<ServidorMcp>;
  /** What would happen on deleting the server (for the first confirmation window). */
  impactoEliminar(id: string): Promise<ImpactoEliminarServidor>;
  /**
   * DELETES a server (irreversible): its exact name must be typed (otherwise ErrorFuente("validacion")).
   * It revokes single-scope gateway tokens; it touches nothing on the MCP server.
   */
  eliminar(id: string, confirmarNombre: string): Promise<ResultadoEliminarServidor>;
  /**
   * DISCONNECTS a server: temporary and reversible. It deletes nothing; the gateway rejects it, the panel does not
   * check it and its queue is not touched. Repeating it changes nothing.
   */
  desconectar(id: string): Promise<ServidorMcp>;
  /**
   * RECONNECTS a disconnected server: first it checks that it responds (if not, it fails with
   * ErrorFuente("servidor") and stays disconnected).
   */
  conectar(id: string): Promise<ServidorMcp>;
  /** Tools a server advertises (each one says whether agents may use it). */
  herramientas(id: string): Promise<HerramientaMcp[]>;
  /**
   * Per-tool permissions of the server: `null` = all, also those that appear later; a list =
   * ONLY those (a new tool stays blocked until added); empty list = none.
   */
  politicaHerramientas(id: string): Promise<string[] | null>;
  /** Sets the per-tool permissions (requires 2FA: it decides what an agent can do). Returns what was saved. */
  fijarPoliticaHerramientas(id: string, permitidas: string[] | null): Promise<string[] | null>;
  /**
   * Changes the encrypted tokens of an own server (owner only, with 2FA): it re-confirms the password, the
   * server checks the new ones BEFORE saving them (if not valid, ErrorFuente("servidor_no_valido") with the field
   * `admin_token` or `mcp_token`) and they are never returned. Returns the server with its new version.
   */
  rotarCredenciales(id: string, solicitud: SolicitudRotarCredenciales): Promise<ServidorMcp>;
  /** Gateway activity on that server, most recent first (50 per page; `cursor` = the next one). */
  actividad(id: string, cursor?: string | null): Promise<PaginaActividad>;
  /** Counters of that server's approval queue (only servers with a queue). */
  resumenCola(id: string): Promise<ResumenCola>;
  /** Re-checks the connection with a server and returns its updated state. */
  comprobar(id: string): Promise<ServidorMcp>;
  /**
   * Adds an EXTERNAL server. It requires the trust declaration (checkbox + password): without it
   * it fails with ErrorFuente("confianza"); a disallowed address, with ErrorFuente("url_no_permitida").
   */
  anadir(solicitud: SolicitudServidor): Promise<ServidorMcp>;
  /**
   * What an EXTERNAL server changed since it was signed (asks the server NOW). Read-only. Errors: those of
   * the check (`servidor_no_valido`, `url_no_permitida`) and `estado` if it is disconnected.
   */
  revisarCambios(id: string): Promise<CambiosServidor>;
  /** OWNER ONLY: all external servers of the platform. */
  listarExternosDePlataforma(): Promise<ExternoDePlataforma[]>;
  /** OWNER ONLY: disables or re-enables an external server for everybody. Error: `no_existe`. */
  desactivarExterno(id: string, desactivar: boolean, motivo?: string): Promise<void>;
  /** OWNER ONLY: blocked domains. */
  listarHostsBloqueados(): Promise<HostBloqueado[]>;
  /** OWNER ONLY: blocks a domain (and its subdomains). Errors: `validacion` (not a domain), `estado` (already there) and `limite`. */
  bloquearHost(host: string, motivo?: string): Promise<HostBloqueado>;
  /** OWNER ONLY: removes a domain from the list. Error: `no_existe`. */
  desbloquearHost(host: string): Promise<void>;
  /** My trust declarations (registrations and re-confirmations), most recent first, with the revoked ones. */
  declaraciones(): Promise<DeclaracionFirmada[]>;
  /** The person's whole record ready to download: accepted text, IP, seals and whether the chain is intact. */
  exportarDeclaraciones(): Promise<unknown>;
  /**
   * Signs the declaration again after reading what changed. Asks for the password (re-authentication). New
   * tools stay BLOCKED until the person enables them. Errors: `clave`, `confianza`, `estado` (it was not needed),
   * `servidor_no_valido`, `sin_2fa`.
   */
  reconfirmar(id: string, solicitud: SolicitudReconfirmar): Promise<ServidorMcp>;
}

/** The person's gateway tokens (they are never Anthropic credentials). */
export interface FuenteTokens {
  listar(): Promise<TokenGateway[]>;
  /** Creates a token. The full value is returned ONLY here. */
  crear(
    nombre: string,
    alcance: string[] | "all",
    caducidad?: CaducidadNuevoToken,
  ): Promise<TokenCreado>;
  revocar(id: string): Promise<TokenGateway>;
  /** Deletes for good an ALREADY revoked token (an active one cannot be deleted: revoke it first). */
  borrar(id: string): Promise<void>;
}

/** Connections of applications such as ChatGPT through OAuth. */
export interface FuenteOauth {
  /** What the application asks for (signed query carried by the `/consent?...` address). Errors: `no_existe` (someone else's or deleted server), `validacion`. */
  ver(consulta: string): Promise<ConsentimientoOauth>;
  /**
   * Accepts (with the permissions left on) or denies. Returns the address to go back to (the application's).
   * Errors: `prohibido` (2FA missing), `validacion`, `no_existe`.
   */
  decidir(consulta: string, aceptar: boolean, alcances?: AlcanceOauth[]): Promise<string>;
  /** My connections; `activo: false` = the OAuth server is off (the section is hidden). */
  conexiones(): Promise<{ activo: boolean; items: ConexionOauth[] }>;
  /** Revokes: access is cut at once. */
  revocar(id: string): Promise<void>;
  /** Deletes an ALREADY revoked connection from the list (it does not prevent reconnecting). Errors: `estado` (still alive), `no_existe`. */
  borrar(id: string): Promise<void>;
}

/** Catalogue of platform servers, by task sections. */
export interface FuenteCatalogo {
  listar(): Promise<SeccionCatalogo[]>;
  /**
   * Activates a platform server on the account (no trust declaration required). The multipurpose one needs
   * a `nombre` (1–40 characters, unique among their servers) and can be activated several times. Errors:
   * `validacion` (invalid name), `estado` (repeated name), `limite` (too many servers).
   */
  activar(
    id: string,
    nombre?: string,
  ): Promise<{ secciones: SeccionCatalogo[]; servidorId: string | null }>;
}

/** Platform users (OWNER ONLY). */
export interface FuenteUsuarios {
  /** All accounts, in alphabetical order. Search and pagination are done by the interface. */
  listar(): Promise<UsuarioListado[]>;
  /**
   * Gives, changes or removes the administrator role of an account. Errors: `no_existe`, `prohibido` (the
   * owner is not touched), `validacion` (no permissions or a non-future date) and `sin_2fa`.
   */
  cambiarRol(id: string, cambio: CambioRol): Promise<UsuarioListado>;
  /**
   * Resets an account's two-step verification (the person lost the device and the codes):
   * its key is deleted, its sessions are closed and they are notified. With the owner's password. Errors:
   * `clave`, `no_existe`, `prohibido` (the owner is not touched) and `estado` (it had no 2FA).
   */
  reiniciarDosFactores(id: string, clave: string): Promise<UsuarioListado>;
  /** An account's profile (measures and declarations history). Errors: `no_existe`, `prohibido`. */
  ficha(id: string): Promise<FichaUsuario>;
  /**
   * Account activity log (sign-in attempts, changes…; last 200 lines). OWNER ONLY; each
   * query is recorded. Errors: `no_existe`, `prohibido`.
   */
  registro(id: string): Promise<EntradaRegistro[]>;
  /** Marks a possible-evasion signal as reviewed (owner only). Errors: `no_existe`, `estado` (already reviewed). */
  revisarSenal(id: string): Promise<void>;
  /** Marks a measure as evidence to keep (owner only). Error: `validacion` (other without a note), `no_existe`. */
  conservarMedida(id: string, motivo: MotivoConservacion, nota?: string): Promise<void>;
  /** Removes the keep mark. Error: `no_existe`. */
  soltarMedida(id: string): Promise<void>;
  /**
   * Applies a measure (suspend, reactivate, block, delete). Re-confirms the password first. Errors: `clave`
   * (wrong password), `validacion` (short explanation, email that does not match…), `estado` (the account does not allow
   * that measure now), `prohibido` and `no_existe`.
   */
  aplicarMedida(id: string, solicitud: SolicitudMedida): Promise<ResultadoMedida>;
}

/** Contact with technical support: public (with or without a session). */
export interface FuenteContacto {
  /** Sends the message. Errors: `validacion` (missing data or invalid email) and `limite` (anti-spam). */
  enviar(solicitud: SolicitudContacto): Promise<AcuseContacto>;
}

/** The owner's reports inbox. */
export interface FuenteBandejaDenuncias {
  listar(): Promise<DenunciaRecibida[]>;
  /**
   * Moves the report to review or closes it (resolved / rejected). Closing requires a reasoned decision of 10 to 1000
   * characters (`validacion`). Errors: `estado` (already closed or invalid transition) and `no_existe`.
   */
  decidir(
    id: string,
    estado: "under_review" | "resolved" | "rejected",
    decision?: string,
  ): Promise<ResultadoDecisionDenuncia>;
}

/** Third-party reports: public (no session). */
export interface FuenteDenuncias {
  /**
   * Sends the report and returns the acknowledgement of receipt. Errors: `validacion` (missing data, badly
   * written email or no good-faith declaration) and `limite` (too many sends in a row: anti-spam).
   */
  enviar(solicitud: SolicitudDenuncia): Promise<AcuseDenuncia>;
}

/** My account and Privacy and data: email, password, two-step verification, sessions and deletion. */
export interface FuenteCuenta {
  obtener(): Promise<EstadoCuenta>;
  /**
   * "Download my data" as the SERVER builds it (`GET /me/export`: profile, servers without credentials, tokens
   * without value, sessions, measures, history…). Only the HTTP source has it; the demonstration one uses `lib/exportacion.ts`.
   */
  exportarMisDatos?(): Promise<unknown>;
  /** Asks to change the email: a link is sent to the NEW email. Errors: `clave`, `validacion`. */
  cambiarCorreo(nuevo: string, clave: string): Promise<EstadoCuenta>;
  /**
   * Changes the profile: user name (1–60), real full name (3–100; requires `declaraIdentidad`) and/or predesigned
   * avatar (`null` = initials). It asks for no password. Error: `validacion`. Returns the account already saved.
   */
  cambiarPerfil(cambios: CambiosPerfil): Promise<EstadoCuenta>;
  /** Saves the recovery email (optional; confirmed with a link sent to it). Errors: `clave`, `validacion`. */
  ponerCorreoRecuperacion(correo: string): Promise<EstadoCuenta>;
  /** Removes the recovery email. Error: `clave`. */
  quitarCorreoRecuperacion(): Promise<EstadoCuenta>;
  /** Changes the password and closes the other sessions. Errors: `clave` (the current one) and `validacion` (the new one). */
  /**
   * Changes the password. By default ALL sessions are closed (this one too): returns `null` and the person must
   * sign in again. `sesiones`: `"all"` (default) closes all; `"others"` closes the others and this one stays open;
   * `"none"` (or `true`, as before) closes none. In the last two it returns the account state.
   */
  cambiarClave(
    actual: string,
    nueva: string,
    sesiones?: ModoSesionesClave | boolean,
  ): Promise<EstadoCuenta | null>;
  /**
   * Starts enabling 2FA and returns the key to enter in the authenticator app.
   * Asks for the password (re-authentication: with a stolen session another phone cannot be linked). Error: `clave`.
   */
  iniciarDosFactores(clave: string): Promise<InicioDosFactores>;
  /**
   * Starts enabling 2FA BY EMAIL: re-confirms the password and sends a code to the email. Regular users
   * only (the owner and delegates use the app). Errors: `clave`, `prohibido`.
   */
  iniciarDosFactoresCorreo(clave: string): Promise<void>;
  /** Confirms the code received and leaves 2FA by email enabled. Error: `validacion` (wrong code). */
  confirmarDosFactoresCorreo(codigo: string): Promise<EstadoCuenta>;
  /** Confirms the 6-digit code and returns the 10 recovery codes (shown ONCE). Error: `validacion`. */
  confirmarDosFactores(
    codigo: string,
  ): Promise<{ codigosRecuperacion: string[]; estado: EstadoCuenta }>;
  /** Disables 2FA. Errors: `clave` and `prohibido` (it is mandatory for whoever administers). */
  desactivarDosFactores(clave: string): Promise<EstadoCuenta>;
  anadirPasskey(nombre: string): Promise<EstadoCuenta>;
  /** Removes a passkey (in case one was created by mistake). */
  quitarPasskey(id: string): Promise<EstadoCuenta>;
  /** Closes all sessions but the current one. */
  cerrarOtrasSesiones(): Promise<EstadoCuenta>;
  /** "My account activity": the account's own latest important events (90 days, max 50). */
  actividad(): Promise<ActividadCuentaEntrada[]>;
  /**
   * Sends another verification link to the account's email. `entregado: false` = the server could not send it now.
   * Errors: `estado` (already verified) and `demasiadas_peticiones` (a 10-minute wait between sends).
   */
  reenviarVerificacion(): Promise<{ entregado: boolean }>;
  /** "Linked accounts": the providers joined to this account and the available ones. */
  cuentasVinculadas(): Promise<CuentasVinculadas>;
  /**
   * Starts linking a provider: re-confirms the password and returns the provider's address the browser
   * must be taken to. The demonstration source does not leave the page: it links on the spot and returns `null`.
   * Errors: `clave`, `no_existe` (provider not active).
   */
  iniciarVinculo(proveedor: ProveedorSocial, clave: string): Promise<string | null>;
  /** Unlinks a provider (asks for the password). Errors: `clave`, `estado` (it is the only way in), `no_existe`. */
  desvincular(proveedor: ProveedorSocial, clave: string): Promise<CuentasVinculadas>;
  /** Closes ONE session from the list. Errors: `no_existe` (no longer exists) and `estado` (it is the current one). */
  cerrarSesion(id: string): Promise<EstadoCuenta>;
  /** Schedules deletion with 14 days of grace. Error: `clave`. */
  programarBaja(clave: string): Promise<EstadoCuenta>;
  /** Cancels the scheduled deletion. */
  cancelarBaja(): Promise<EstadoCuenta>;
}

/** Moderation queue: cases pending human review. */
export interface FuenteModeracion {
  listar(): Promise<CasoModeracion[]>;
  /**
   * Decides a case. The reasoning is mandatory (it is communicated to the person; DSA art. 17). Errors:
   * `validacion` (no reason, over 500 characters, or "reactivate with a warning" when it would be the
   * third warning: it must be a block), `estado` (already resolved) and `no_existe`.
   */
  resolver(id: string, decision: DecisionCaso, motivo: string): Promise<CasoModeracion>;
}

/** Sign-up invitations: create, resend, regenerate the code and revoke. */
export interface FuenteInvitaciones {
  listar(): Promise<ListaInvitaciones>;
  /**
   * Creates the invitation and "sends" the link by email. Errors: `validacion` (email, days 1–7,
   * permissions or date) and `limite` (too many pending).
   */
  crear(solicitud: SolicitudInvitacion): Promise<InvitacionConCodigo>;
  /** Resends the link (maximum 3 sends → `limite`). Pending ones only (`estado`). */
  reenviar(id: string): Promise<ResultadoReenvio>;
  /** Generates a new code; the previous stops working. Pending ones only (`estado`). */
  regenerar(id: string): Promise<InvitacionConCodigo>;
  revocar(id: string): Promise<Invitacion>;
  /**
   * Deletes for good a revoked or expired invitation (clean up the list). Pending and used ones cannot be
   * deleted (`estado`). A revoked one is not reactivated: another is created.
   */
  borrar(id: string): Promise<void>;
  /**
   * Lifts the block on a previously deleted email, OWNER ONLY. Re-confirms the password first.
   * After that it can be invited again. Errors: `clave` (wrong password), `validacion` (reason of 10 to 500
   * characters), `prohibido` (not the owner) and `no_existe` (that email was not blocked).
   */
  desbloquearCorreo(correo: string, motivo: string, clave: string): Promise<void>;
}

/** The person's preferences (for now, the trash's automatic deletion period). */
export interface FuenteAjustes {
  obtener(): Promise<AjustesUsuario>;
  /** Saves the changes and returns the settings in force. Error: `validacion` (period not allowed). */
  guardar(cambios: CambiosAjustes): Promise<AjustesUsuario>;
  /**
   * Reports that the person is using the panel (keyboard, mouse, touch): renews the inactivity-logout clock.
   * Only needed if they have it enabled; failures are ignored.
   */
  registrarActividad(): Promise<void>;
}

/** Set of all the data sources. It grows with each phase. */
/** Notice inbox: the list, "seen", "dismiss" and real time. */
export interface FuenteAvisos {
  /** Active, non-dismissed notices (most serious first). Before answering the server brings them up to date. */
  listar(): Promise<AvisoBuzon[]>;
  /** Opening the inbox: marks all visible notices as seen. */
  marcarVistos(): Promise<void>;
  /** "I already know": hides the notice while the condition stays active. */
  descartar(id: string): Promise<void>;
  /** Real-time changes (over the same channel as the inbox). Returns the function that stops listening. */
  suscribir(oyente: (evento: EventoAvisos) => void): () => void;
}

export interface FuenteDatos {
  avisos: FuenteAvisos;
  ajustes: FuenteAjustes;
  acceso: FuenteAcceso;
  bandeja: FuenteBandeja;
  servidores: FuenteServidores;
  tokens: FuenteTokens;
  oauth: FuenteOauth;
  catalogo: FuenteCatalogo;
  usuarios: FuenteUsuarios;
  invitaciones: FuenteInvitaciones;
  bandejaDenuncias: FuenteBandejaDenuncias;
  moderacion: FuenteModeracion;
  cuenta: FuenteCuenta;
  denuncias: FuenteDenuncias;
  contacto: FuenteContacto;
}

const porDefecto = crearFuenteDatos();
const ContextoDatos = createContext<FuenteDatos>(porDefecto);

/** Provides the data source to the application (by default, the sample one). */
export function ProveedorDatos({
  children,
  fuente,
}: {
  children: ReactNode;
  /** Allows injecting another source (for example, in tests). */
  fuente?: FuenteDatos;
}) {
  // Without an injected source, the one that corresponds to this build (mock or http).
  return <ContextoDatos.Provider value={fuente ?? porDefecto}>{children}</ContextoDatos.Provider>;
}

/** Access to the data source from any client component. */
export function useDatos(): FuenteDatos {
  return useContext(ContextoDatos);
}
