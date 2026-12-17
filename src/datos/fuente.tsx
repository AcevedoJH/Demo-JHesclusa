"use client";

/**
 * «Fuente de datos» de la interfaz: el CONTRATO que cualquier origen de datos debe cumplir.
 * Hoy hay una implementación de ejemplo (mock). Cuando exista el backend, se escribirá otra
 * que llame a la API (doc 15) y las pantallas NO cambian: solo se sustituye aquí.
 */
import { createContext, useContext, type ReactNode } from "react";
import type {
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

/** Operaciones de acceso y cuenta (registro, invitación, cuenta suspendida). */
export interface FuenteAcceso {
  /** Si el token de invitación es válido, devuelve el correo invitado; si no, null (sin más detalle). */
  consultarInvitacion(token: string): Promise<{ correo: string } | null>;
  /**
   * Gasta el enlace del correo de verificación. `true` = verificado; `false` = enlace desconocido, caducado o ya
   * usado (un único resultado neutro).
   */
  verificarCorreo(token: string): Promise<boolean>;
  /**
   * «Olvidé mi contraseña»: pide el enlace por correo. SIEMPRE termina igual (exista o no la cuenta); lo único que
   * puede fallar es `demasiadas_peticiones` (límite por IP).
   */
  solicitarRecuperacion(correo: string): Promise<void>;
  /** Gasta el enlace del correo NUEVO y aplica el cambio de correo. `false` = desconocido, caducado o ya usado. */
  confirmarCambioCorreo(token: string): Promise<boolean>;
  /** Confirma el correo de recuperación con el enlace que llegó a él (un solo uso). */
  confirmarCorreoRecuperacion(token: string): Promise<boolean>;
  /** Gasta el enlace del correo ANTIGUO (7 días) y deshace el cambio; cierra todas las sesiones. `false` = no vale. */
  revertirCambioCorreo(token: string): Promise<boolean>;
  /** Gasta el enlace de recuperación y fija la contraseña nueva. `false` = enlace desconocido, caducado o ya usado. */
  restablecerClave(token: string, nuevaClave: string, mantenerSesiones?: boolean): Promise<boolean>;
  /** Crea la cuenta. El servidor repite SIEMPRE todas las comprobaciones. */
  registrar(solicitud: SolicitudRegistro): Promise<ResultadoRegistro>;
  /** Estado de la cuenta suspendida de la persona con sesión (aviso 1, 2 o 3). */
  estadoCuentaSuspendida(): Promise<EstadoCuentaSuspendida>;
  /** Envía la declaración del usuario para la revisión humana. */
  enviarDeclaracion(declaracion: DeclaracionUsuario): Promise<void>;
  /** Persona con sesión iniciada, o null si no hay. */
  obtenerSesion(): Promise<Usuario | null>;
  /**
   * Primer paso del acceso. Devuelve `ok` (con la persona), `dos_factores` (falta el código) o
   * `credenciales` (no válidas, sin más detalle). Error: `demasiadas_peticiones` (límite de intentos).
   */
  iniciarSesion(correo: string, clave: string): Promise<ResultadoInicioSesion>;
  /** Segundo paso (tras `dos_factores`): devuelve la persona, o null si el código no es válido. */
  completarDosFactores(codigo: CodigoDosFactores): Promise<Usuario | null>;
  /** Manda al correo el código del segundo paso (solo para quien eligió el correo como segundo factor). */
  enviarCodigoCorreo(): Promise<void>;
  /** Cierra la sesión. */
  cerrarSesion(): Promise<void>;
  /** Proveedores con los que se puede entrar ahora (los que el servidor tiene configurados). Sin ninguno: lista vacía. */
  proveedoresSociales(): Promise<ProveedorSocial[]>;
  /**
   * Empieza el acceso o el registro con un proveedor: devuelve la dirección del proveedor a la que hay que
   * llevar al navegador. Errores: `no_existe` (proveedor no activo) y `demasiadas_peticiones`.
   */
  iniciarSocial(proveedor: ProveedorSocial, intencion: "login" | "register"): Promise<string>;
  /** Tras volver del proveedor para registrarse: lo que demostró (correo fijado), o `null` si no hay prueba vigente. */
  identidadSocial(): Promise<IdentidadSocial | null>;
}

/**
 * Bandeja de aprobación: las publicaciones que propone el agente y las acciones de una persona.
 * Cada operación que modifica indica la `version` que la persona vio; si ya cambió, falla con
 * ErrorFuente("version"). Los errores son siempre ErrorFuente (ver errores.ts).
 */
export interface FuenteBandeja {
  /** Todas las publicaciones (más recientes primero). */
  listar(): Promise<Publicacion[]>;
  /** Una publicación por id (para recargarla tras un conflicto). */
  obtener(id: string): Promise<Publicacion>;
  editar(id: string, version: number, cambios: CambiosPublicacion): Promise<Publicacion>;
  /** Aprueba; con `ahora` se publica de inmediato. */
  aprobar(id: string, version: number, opciones: { ahora: boolean }): Promise<Publicacion>;
  rechazar(id: string, version: number, motivo: string): Promise<Publicacion>;
  /**
   * REABRE un rechazo: una publicación rechazada vuelve a «pending_approval» (sin el motivo) por si se
   * rechazó sin querer (MCP-08). Solo vale desde «rejected» y fuera de la papelera → si no, error «estado».
   */
  reabrir(id: string, version: number): Promise<Publicacion>;
  /**
   * REINTENTA un fallo: una publicación «failed» vuelve a «pending_approval» (sin el error) para que la persona
   * decida de nuevo (MCP-11). NO publica nada. Solo vale desde «failed» y fuera de la papelera → si no, error «estado».
   */
  reintentar(id: string, version: number): Promise<Publicacion>;
  /**
   * DESHACE una aprobación: una publicación aprobada y aún en cola ("pending") vuelve a
   * "pending_approval" para poder corregirla (MCP-06). Si ya se está publicando → error «estado».
   */
  deshacerAprobacion(id: string, version: number): Promise<Publicacion>;
  /**
   * Envía una publicación a la PAPELERA (no se borra: se puede restaurar). Vale para pendientes,
   * en cola (deja de estar en cola: no se publicará), rechazadas, fallidas y publicadas (esto solo
   * la quita del panel, NO la borra de Instagram). Si ya se está publicando → error «estado».
   */
  enviarAPapelera(id: string, version: number): Promise<Publicacion>;
  /**
   * Saca una publicación de la papelera. Si estaba EN COLA vuelve como «pendiente de aprobación»
   * (hay que volver a aprobarla: su fecha puede haber pasado); si no, recupera su estado.
   */
  restaurar(id: string, version: number): Promise<Publicacion>;
  /** Elimina PARA SIEMPRE una publicación de la papelera (si no está en la papelera → error «estado»). */
  eliminarDefinitivamente(id: string, version: number): Promise<void>;
  /** Elimina para siempre todo lo que hay en la papelera; devuelve cuántas publicaciones eran. */
  vaciarPapelera(): Promise<number>;
  avisos(): Promise<AvisosBandeja>;
  /**
   * Elige el servidor con cola cuya bandeja se muestra (selector de servidor, ADR-030). Todas las operaciones
   * siguientes (listar, editar, aprobar…) van a ese servidor. Es síncrono: solo recuerda el id.
   */
  usarServidor(id: string): void;
  /** Se suscribe a los cambios en tiempo real. Devuelve la función para cancelar. */
  suscribir(oyente: (evento: EventoBandeja) => void): () => void;
  /** Solo la fuente de ejemplo: acciones para probar casos difíciles en el modo demo. */
  demo?: {
    /** Simula que OTRA persona cambió la publicación (provoca un conflicto de versión). */
    simularCambioAjeno(id: string): void;
    /** Simula que el agente propone una publicación nueva. */
    simularNuevaPropuesta(): void;
  };
}

/** Servidores MCP registrados: lista, herramientas, comprobación de salud y alta de servidores externos. */
export interface FuenteServidores {
  listar(): Promise<ServidorMcp[]>;
  /** Secciones del menú por categoría (BE-8): solo con servidores conectados, con selector y contadores. */
  secciones(): Promise<SeccionServidores[]>;
  /**
   * Módulos de un servidor MULTIUSO con su esquema, en el idioma pedido. Los secretos solo dicen si están guardados.
   * Errores: `no_existe` (no es multiuso o no es suyo), `estado` (desconectado), `servidor` (el MCP no contesta).
   */
  modulos(id: string, idioma: "es" | "en"): Promise<ModuloServidor[]>;
  /** Activa o actualiza un módulo. Errores: `validacion` (con el campo y el motivo), `no_existe`, `servidor`. */
  guardarModulo(
    id: string,
    modulo: string,
    valores: ValoresModulo,
    idioma: "es" | "en",
    /** Solo en el módulo de Instagram: caducidad de su token (fecha de emisión, «válido por» y aviso). */
    caducidad?: CaducidadInstagram,
  ): Promise<ModuloServidor>;
  /**
   * Ayuda de configuración de un campo (p. ej. «Detectar mi chat»): NO guarda nada; devuelve un resultado para
   * rellenar el campo. Errores: `validacion` (con el campo y el motivo), `no_existe`, `servidor`.
   */
  ejecutarAccionModulo(
    id: string,
    modulo: string,
    accion: string,
    valores: ValoresModulo,
    idioma: "es" | "en",
  ): Promise<Record<string, string>>;
  /** Desactiva un módulo y borra sus credenciales. */
  quitarModulo(id: string, modulo: string): Promise<void>;
  /** Un servidor por id (con su versión, para editarlo). */
  obtener(id: string): Promise<ServidorMcp>;
  /**
   * Cambia el nombre y/o la categoría. `version` es la que vio la persona: si el servidor ya cambió,
   * falla con ErrorFuente("version") (concurrencia optimista).
   */
  editar(
    id: string,
    version: number,
    cambios: {
      nombre?: string;
      categoria?: CategoriaServidor;
      /** Fecha (AAAA-MM-DD) de emisión del token de Instagram; `null` la borra. */
      tokenEmitidoEn?: string | null;
      /** «Válido por» (días) y antelación del aviso (3, 7, 14 o 30; `null` = sin aviso). */
      tokenValidoDias?: number;
      tokenAvisoDias?: number | null;
    },
  ): Promise<ServidorMcp>;
  /**
   * Da de alta un servidor PROPIO de la plataforma (solo el titular, con 2FA): primero reconfirma la contraseña y
   * después el servidor se comprueba antes de guardarse. Fallos: ErrorFuente("clave") si la contraseña no vale,
   * ("servidor_no_valido") si no responde / rechaza su token / no es de cola (con `detalle.campo` y `detalle.motivo`),
   * ("validacion") si un dato está mal, ("estado") si el nombre ya existe, ("limite") si hay demasiados.
   */
  registrar(solicitud: SolicitudServidorPropio): Promise<ServidorMcp>;
  /** Qué pasaría al eliminar el servidor (para la primera ventana de confirmación). */
  impactoEliminar(id: string): Promise<ImpactoEliminarServidor>;
  /**
   * ELIMINA un servidor (ADR-031, irreversible): hay que escribir su nombre exacto (si no, ErrorFuente("validacion")).
   * Revoca los tokens de gateway de alcance único; no toca nada del servidor MCP.
   */
  eliminar(id: string, confirmarNombre: string): Promise<ResultadoEliminarServidor>;
  /**
   * DESCONECTA un servidor (ADR-031): temporal y reversible. No borra nada; el gateway lo rechaza, el panel no lo
   * comprueba y su cola no se toca. Repetirlo no cambia nada.
   */
  desconectar(id: string): Promise<ServidorMcp>;
  /**
   * Vuelve a CONECTAR un servidor desconectado: antes comprueba que responde (si no, falla con
   * ErrorFuente("servidor") y sigue desconectado).
   */
  conectar(id: string): Promise<ServidorMcp>;
  /** Herramientas que anuncia un servidor (cada una dice si los agentes pueden usarla). */
  herramientas(id: string): Promise<HerramientaMcp[]>;
  /**
   * Permisos por herramienta del servidor (ADR-040): `null` = todas, también las que aparezcan después; una lista =
   * SOLO esas (una herramienta nueva queda bloqueada hasta añadirla); lista vacía = ninguna.
   */
  politicaHerramientas(id: string): Promise<string[] | null>;
  /** Fija los permisos por herramienta (exige el 2FA: decide qué puede hacer un agente). Devuelve lo guardado. */
  fijarPoliticaHerramientas(id: string, permitidas: string[] | null): Promise<string[] | null>;
  /**
   * Cambia los tokens cifrados de un servidor propio (solo el titular, con 2FA): reconfirma la contraseña, el
   * servidor comprueba los nuevos ANTES de guardarlos (si no valen, ErrorFuente("servidor_no_valido") con el campo
   * `admin_token` o `mcp_token`) y nunca se devuelven. Devuelve el servidor con su versión nueva.
   */
  rotarCredenciales(id: string, solicitud: SolicitudRotarCredenciales): Promise<ServidorMcp>;
  /** Actividad del gateway en ese servidor, la más reciente primero (50 por página; `cursor` = la siguiente). */
  actividad(id: string, cursor?: string | null): Promise<PaginaActividad>;
  /** Contadores de la cola de aprobación de ese servidor (solo los servidores con cola). */
  resumenCola(id: string): Promise<ResumenCola>;
  /** Vuelve a comprobar la conexión con un servidor y devuelve su estado actualizado. */
  comprobar(id: string): Promise<ServidorMcp>;
  /**
   * Añade un servidor EXTERNO. Exige la declaración de confianza (casilla + contraseña): sin ella
   * falla con ErrorFuente("confianza"); una dirección no permitida, con ErrorFuente("url_no_permitida").
   */
  anadir(solicitud: SolicitudServidor): Promise<ServidorMcp>;
  /**
   * Qué cambió un servidor EXTERNO desde que se firmó (pregunta al servidor AHORA). Solo lectura. Errores: los de
   * la comprobación (`servidor_no_valido`, `url_no_permitida`) y `estado` si está desconectado.
   */
  revisarCambios(id: string): Promise<CambiosServidor>;
  /** SOLO EL TITULAR (BE-6, 6.8): todos los servidores externos de la plataforma. */
  listarExternosDePlataforma(): Promise<ExternoDePlataforma[]>;
  /** SOLO EL TITULAR: desactiva o reactiva un externo para todos. Error: `no_existe`. */
  desactivarExterno(id: string, desactivar: boolean, motivo?: string): Promise<void>;
  /** SOLO EL TITULAR: dominios bloqueados. */
  listarHostsBloqueados(): Promise<HostBloqueado[]>;
  /** SOLO EL TITULAR: bloquea un dominio (y sus subdominios). Errores: `validacion` (no es un dominio), `estado` (ya estaba) y `limite`. */
  bloquearHost(host: string, motivo?: string): Promise<HostBloqueado>;
  /** SOLO EL TITULAR: quita un dominio de la lista. Error: `no_existe`. */
  desbloquearHost(host: string): Promise<void>;
  /** Mis declaraciones de confianza (altas y reconfirmaciones), la más reciente primero, con las revocadas. */
  declaraciones(): Promise<DeclaracionFirmada[]>;
  /** Todo el registro propio listo para descargar: texto aceptado, IP, sellos y si la cadena está íntegra. */
  exportarDeclaraciones(): Promise<unknown>;
  /**
   * Vuelve a firmar la declaración tras leer lo que cambió. Pide la contraseña (reautenticación). Las herramientas
   * nuevas quedan BLOQUEADAS hasta que la persona las active. Errores: `clave`, `confianza`, `estado` (no hacía falta),
   * `servidor_no_valido`, `sin_2fa`.
   */
  reconfirmar(id: string, solicitud: SolicitudReconfirmar): Promise<ServidorMcp>;
}

/** Tokens de gateway de la persona (doc 02 y ADR-011: nunca son credenciales de Anthropic). */
export interface FuenteTokens {
  listar(): Promise<TokenGateway[]>;
  /** Crea un token. El valor completo se devuelve SOLO aquí. */
  crear(
    nombre: string,
    alcance: string[] | "all",
    caducidad?: CaducidadNuevoToken,
  ): Promise<TokenCreado>;
  revocar(id: string): Promise<TokenGateway>;
  /** Borra del todo un token YA revocado (uno activo no se puede borrar: primero se revoca). */
  borrar(id: string): Promise<void>;
}

/** Catálogo de servidores de la plataforma, por secciones de tareas. */
export interface FuenteCatalogo {
  listar(): Promise<SeccionCatalogo[]>;
  /**
   * Activa un servidor de la plataforma en la cuenta (no requiere declaración de confianza). El multiuso necesita
   * un `nombre` (1–40 caracteres, único entre sus servidores) y se puede activar varias veces. Errores:
   * `validacion` (nombre no válido), `estado` (nombre repetido), `limite` (demasiados servidores).
   */
  activar(
    id: string,
    nombre?: string,
  ): Promise<{ secciones: SeccionCatalogo[]; servidorId: string | null }>;
}

/** Usuarios de la plataforma (SOLO el titular; doc 20 §3.10). */
export interface FuenteUsuarios {
  /** Todas las cuentas, por orden alfabético. La búsqueda y la paginación las hace la interfaz. */
  listar(): Promise<UsuarioListado[]>;
  /**
   * Da, cambia o quita el rol de administrador a una cuenta. Errores: `no_existe`, `prohibido` (el
   * titular no se toca), `validacion` (sin permisos o fecha no futura) y `sin_2fa`.
   */
  cambiarRol(id: string, cambio: CambioRol): Promise<UsuarioListado>;
  /**
   * Reinicia la verificación en dos pasos de una cuenta (la persona perdió el dispositivo y los códigos):
   * se borra su clave, se cierran sus sesiones y se le avisa. Con la contraseña del titular. Errores:
   * `clave`, `no_existe`, `prohibido` (el titular no se toca) y `estado` (no tenía 2FA).
   */
  reiniciarDosFactores(id: string, clave: string): Promise<UsuarioListado>;
  /** La ficha de una cuenta (historial de medidas y declaraciones). Errores: `no_existe`, `prohibido`. */
  ficha(id: string): Promise<FichaUsuario>;
  /**
   * Registro de actividad de la cuenta (intentos de entrar, cambios…; últimas 200 líneas). SOLO el titular; cada
   * consulta queda anotada. Errores: `no_existe`, `prohibido`.
   */
  registro(id: string): Promise<EntradaRegistro[]>;
  /** Marca una señal de posible evasión como revisada (solo el titular). Errores: `no_existe`, `estado` (ya revisada). */
  revisarSenal(id: string): Promise<void>;
  /** Marca una medida como evidencia que se conserva (solo el titular). Error: `validacion` (otro sin nota), `no_existe`. */
  conservarMedida(id: string, motivo: MotivoConservacion, nota?: string): Promise<void>;
  /** Quita la marca de conservación. Error: `no_existe`. */
  soltarMedida(id: string): Promise<void>;
  /**
   * Aplica una medida (suspender, reactivar, bloquear, borrar). Reconfirma la contraseña primero. Errores: `clave`
   * (contraseña incorrecta), `validacion` (explicación corta, correo que no coincide…), `estado` (la cuenta no admite
   * esa medida ahora), `prohibido` y `no_existe`.
   */
  aplicarMedida(id: string, solicitud: SolicitudMedida): Promise<ResultadoMedida>;
}

/** Contacto con soporte técnico: público (con o sin sesión). */
export interface FuenteContacto {
  /** Envía el mensaje. Errores: `validacion` (faltan datos o el correo no es válido) y `limite` (anti-spam). */
  enviar(solicitud: SolicitudContacto): Promise<AcuseContacto>;
}

/** Bandeja de denuncias del titular (BE-17). */
export interface FuenteBandejaDenuncias {
  listar(): Promise<DenunciaRecibida[]>;
  /**
   * Pasa la denuncia a revisión o la cierra (resuelta / rechazada). Cerrar exige una decisión motivada de 10 a 1000
   * caracteres (`validacion`). Errores: `estado` (ya cerrada o transición no válida) y `no_existe`.
   */
  decidir(
    id: string,
    estado: "under_review" | "resolved" | "rejected",
    decision?: string,
  ): Promise<ResultadoDecisionDenuncia>;
}

/** Denuncias de terceros: pública (sin sesión). */
export interface FuenteDenuncias {
  /**
   * Envía la denuncia y devuelve el acuse de recibo. Errores: `validacion` (faltan datos, correo
   * mal escrito o sin declaración de buena fe) y `limite` (demasiados envíos seguidos: anti-spam).
   */
  enviar(solicitud: SolicitudDenuncia): Promise<AcuseDenuncia>;
}

/** Mi cuenta y Privacidad y datos (doc 20 §3): correo, contraseña, verificación en dos pasos, sesiones y baja. */
export interface FuenteCuenta {
  obtener(): Promise<EstadoCuenta>;
  /**
   * «Descargar mis datos» tal como lo arma el SERVIDOR (`GET /me/export`: perfil, servidores sin credenciales, tokens
   * sin valor, sesiones, medidas, historial…). Solo la fuente HTTP lo tiene; la de demostración usa `lib/exportacion.ts`.
   */
  exportarMisDatos?(): Promise<unknown>;
  /** Pide cambiar el correo: se envía un enlace al NUEVO correo. Errores: `clave`, `validacion`. */
  cambiarCorreo(nuevo: string, clave: string): Promise<EstadoCuenta>;
  /**
   * Cambia el perfil: nombre de usuario (1–60), nombre completo real (3–100; exige `declaraIdentidad`) y/o avatar
   * prediseñado (`null` = iniciales). No pide contraseña. Error: `validacion`. Devuelve la cuenta ya guardada.
   */
  cambiarPerfil(cambios: CambiosPerfil): Promise<EstadoCuenta>;
  /** Guarda el correo de recuperación (opcional; se confirma con un enlace enviado a él). Errores: `clave`, `validacion`. */
  ponerCorreoRecuperacion(correo: string): Promise<EstadoCuenta>;
  /** Quita el correo de recuperación. Error: `clave`. */
  quitarCorreoRecuperacion(): Promise<EstadoCuenta>;
  /** Cambia la contraseña y cierra las demás sesiones. Errores: `clave` (la actual) y `validacion` (la nueva). */
  /**
   * Cambia la contraseña. Por defecto se cierran TODAS las sesiones (también esta): devuelve `null` y la persona debe
   * volver a entrar. `sesiones`: `"all"` (defecto) cierra todas; `"others"` cierra las demás y esta sigue abierta;
   * `"none"` (o `true`, como antes) no cierra ninguna. En los dos últimos devuelve el estado de la cuenta.
   */
  cambiarClave(
    actual: string,
    nueva: string,
    sesiones?: ModoSesionesClave | boolean,
  ): Promise<EstadoCuenta | null>;
  /**
   * Empieza a activar el 2FA y devuelve la clave a introducir en la aplicación de autenticación.
   * Pide la contraseña (reautenticación: con una sesión robada no se puede ligar otro móvil). Error: `clave`.
   */
  iniciarDosFactores(clave: string): Promise<InicioDosFactores>;
  /**
   * Empieza a activar el 2FA POR CORREO: reconfirma la contraseña y manda un código al correo. Solo usuarios
   * normales (titular y delegados usan la aplicación). Errores: `clave`, `prohibido`.
   */
  iniciarDosFactoresCorreo(clave: string): Promise<void>;
  /** Confirma el código recibido y deja el 2FA por correo activado. Error: `validacion` (código incorrecto). */
  confirmarDosFactoresCorreo(codigo: string): Promise<EstadoCuenta>;
  /** Confirma el código de 6 dígitos y devuelve los 10 códigos de recuperación (se ven UNA vez). Error: `validacion`. */
  confirmarDosFactores(
    codigo: string,
  ): Promise<{ codigosRecuperacion: string[]; estado: EstadoCuenta }>;
  /** Desactiva el 2FA. Errores: `clave` y `prohibido` (es obligatoria para quien administra). */
  desactivarDosFactores(clave: string): Promise<EstadoCuenta>;
  anadirPasskey(nombre: string): Promise<EstadoCuenta>;
  /** Quita una passkey (por si se creó una por error). */
  quitarPasskey(id: string): Promise<EstadoCuenta>;
  /** Cierra todas las sesiones menos la actual. */
  cerrarOtrasSesiones(): Promise<EstadoCuenta>;
  /** «Actividad de mi cuenta»: los últimos movimientos importantes de la propia cuenta (90 días, máx. 50). */
  actividad(): Promise<ActividadCuentaEntrada[]>;
  /**
   * Manda otro enlace de verificación al correo de la cuenta. `entregado: false` = el servidor no pudo enviarlo ahora.
   * Errores: `estado` (ya está verificado) y `demasiadas_peticiones` (hay que esperar 10 minutos entre envíos).
   */
  reenviarVerificacion(): Promise<{ entregado: boolean }>;
  /** «Cuentas vinculadas»: los proveedores unidos a esta cuenta y los disponibles. */
  cuentasVinculadas(): Promise<CuentasVinculadas>;
  /**
   * Empieza a vincular un proveedor: reconfirma la contraseña y devuelve la dirección del proveedor a la que llevar
   * al navegador. La fuente de demostración no sale de la página: vincula en el acto y devuelve `null`.
   * Errores: `clave`, `no_existe` (proveedor no activo).
   */
  iniciarVinculo(proveedor: ProveedorSocial, clave: string): Promise<string | null>;
  /** Desvincula un proveedor (pide la contraseña). Errores: `clave`, `estado` (es la única forma de entrar), `no_existe`. */
  desvincular(proveedor: ProveedorSocial, clave: string): Promise<CuentasVinculadas>;
  /** Cierra UNA sesión de la lista. Errores: `no_existe` (ya no existe) y `estado` (es la actual). */
  cerrarSesion(id: string): Promise<EstadoCuenta>;
  /** Programa la baja con 14 días de gracia. Error: `clave`. */
  programarBaja(clave: string): Promise<EstadoCuenta>;
  /** Cancela la baja programada. */
  cancelarBaja(): Promise<EstadoCuenta>;
}

/** Cola de moderación (doc 11): casos pendientes de revisión humana. */
export interface FuenteModeracion {
  listar(): Promise<CasoModeracion[]>;
  /**
   * Decide un caso. La motivación es obligatoria (se comunica a la persona; DSA art. 17). Errores:
   * `validacion` (sin motivo, de más de 500 caracteres, o «reactivar con aviso» cuando sería el
   * tercer aviso: toca bloquear), `estado` (ya estaba resuelto) y `no_existe`.
   */
  resolver(id: string, decision: DecisionCaso, motivo: string): Promise<CasoModeracion>;
}

/** Invitaciones para registrarse (doc 23): crear, reenviar, regenerar el código y revocar. */
export interface FuenteInvitaciones {
  listar(): Promise<ListaInvitaciones>;
  /**
   * Crea la invitación y «envía» el enlace por correo. Errores: `validacion` (correo, días 1–7,
   * permisos o fecha) y `limite` (demasiadas pendientes).
   */
  crear(solicitud: SolicitudInvitacion): Promise<InvitacionConCodigo>;
  /** Reenvía el enlace (máximo 3 envíos → `limite`). Solo las pendientes (`estado`). */
  reenviar(id: string): Promise<ResultadoReenvio>;
  /** Genera un código nuevo; el anterior deja de valer. Solo las pendientes (`estado`). */
  regenerar(id: string): Promise<InvitacionConCodigo>;
  revocar(id: string): Promise<Invitacion>;
  /**
   * Borra del todo una invitación revocada o caducada (limpiar la lista). Las pendientes y las usadas no se pueden
   * borrar (`estado`). Una revocada no se reactiva: se crea otra.
   */
  borrar(id: string): Promise<void>;
  /**
   * Levanta el bloqueo de un correo borrado antes (BE-16 bis), SOLO el titular. Reconfirma la contraseña primero.
   * Después se puede volver a invitar. Errores: `clave` (contraseña incorrecta), `validacion` (motivo de 10 a 500
   * caracteres), `prohibido` (no es el titular) y `no_existe` (ese correo no estaba bloqueado).
   */
  desbloquearCorreo(correo: string, motivo: string, clave: string): Promise<void>;
}

/** Preferencias de la persona (de momento, el plazo de borrado automático de la papelera). */
export interface FuenteAjustes {
  obtener(): Promise<AjustesUsuario>;
  /** Guarda los cambios y devuelve los ajustes vigentes. Error: `validacion` (plazo no permitido). */
  guardar(cambios: CambiosAjustes): Promise<AjustesUsuario>;
  /**
   * Avisa de que la persona está usando el panel (teclado, ratón, toque): renueva el reloj del cierre por inactividad.
   * Solo hace falta si lo tiene activado; los fallos se ignoran.
   */
  registrarActividad(): Promise<void>;
}

/** Conjunto de todas las fuentes de datos. Se amplía con cada fase. */
/** Buzón de avisos (BE-9, ADR-032): la lista, «visto», «descartar» y el tiempo real. */
export interface FuenteAvisos {
  /** Los avisos activos y no descartados (lo más grave primero). Antes de contestar el servidor los pone al día. */
  listar(): Promise<AvisoBuzon[]>;
  /** Abrir el buzón: marca como vistos todos los avisos visibles. */
  marcarVistos(): Promise<void>;
  /** «Ya lo sé»: oculta el aviso mientras la condición siga activa. */
  descartar(id: string): Promise<void>;
  /** Cambios en tiempo real (por el mismo canal que la bandeja). Devuelve la función que deja de escuchar. */
  suscribir(oyente: (evento: EventoAvisos) => void): () => void;
}

export interface FuenteDatos {
  avisos: FuenteAvisos;
  ajustes: FuenteAjustes;
  acceso: FuenteAcceso;
  bandeja: FuenteBandeja;
  servidores: FuenteServidores;
  tokens: FuenteTokens;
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

/** Ofrece la fuente de datos a la aplicación (por defecto, la de ejemplo). */
export function ProveedorDatos({
  children,
  fuente,
}: {
  children: ReactNode;
  /** Permite inyectar otra fuente (por ejemplo, en las pruebas). */
  fuente?: FuenteDatos;
}) {
  // Sin fuente inyectada, la que corresponde a esta compilación (mock o http).
  return <ContextoDatos.Provider value={fuente ?? porDefecto}>{children}</ContextoDatos.Provider>;
}

/** Acceso a la fuente de datos desde cualquier componente de cliente. */
export function useDatos(): FuenteDatos {
  return useContext(ContextoDatos);
}
