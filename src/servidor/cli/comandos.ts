/**
 * Los comandos de administración, como funciones PURAS respecto a su entorno (reciben la base de datos,
 * la bóveda y cómo pedir un secreto), para poder probarlos con PGlite sin tocar nada real.
 * El archivo `scripts/sembrar.ts` solo los conecta con la base de datos y el teclado de verdad.
 */
import { and, eq } from "drizzle-orm";
import { anotar } from "../auditoria";
import type { Auth } from "../auth/auth";
import { LONGITUD_MINIMA_CONTRASENA } from "../auth/auth";
import { hashContrasena } from "../auth/contrasenas";
import { verificarCadena } from "../confianza/sello";
import { sembrarTitular } from "../auth/siembra";
import { account, servidoresMcp, session, twoFactor, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import {
  comprobarEndpointMcp,
  comprobarManifiesto,
  ErrorComprobacion,
} from "../mcp/comprobacionAlta";
import { registrarServidorCola, validarDatosServidorCola } from "../mcp/registro";
import { diasRestantesToken, fechaEmisionValida } from "../mcp/tokenExterno";
import type { Boveda } from "../secretos/boveda";
import { exigir, texto, type Argumentos } from "./argumentos";

export interface EntornoCli {
  bd: Bd;
  boveda: Boveda;
  /** Pide un secreto: de un fichero (`--clave-file`) o, si no se dio, por teclado sin mostrarlo. */
  secreto(etiqueta: string, ficheroOpcional: string | undefined): Promise<string>;
  /** Crea la librería de acceso con las altas ABIERTAS (solo para sembrar al titular). */
  authConAltas(): Auth;
  /** Escribe una línea para quien ejecuta el script. */
  decir(linea: string): void;
  /** Clave de sellado de las declaraciones (derivada de `BETTER_AUTH_SECRET`); solo la usa `verificar-declaraciones`. */
  claveSello?: Buffer;
  /** `fetch` para comprobar el MCP (se sustituye en las pruebas). */
  fetchMcp?: typeof fetch;
}

/** `titular --correo … --nombre … [--clave-file …]`: crea la cuenta del titular (una sola vez). */
export async function comandoTitular(e: EntornoCli, a: Argumentos): Promise<void> {
  const correo = exigir(a, "correo");
  const nombre = exigir(a, "nombre");
  const contrasena = await e.secreto(
    "Contraseña del titular (mínimo 12 caracteres)",
    texto(a, "clave-file"),
  );
  const r = await sembrarTitular(e.bd, e.authConAltas(), { correo, nombre, contrasena });
  e.decir(
    r.creado
      ? `✓ Titular creado: ${correo}. Entra en el panel y activa el 2FA en Ajustes → Mi cuenta.`
      : "Ya existía un titular: no se ha cambiado nada.",
  );
}

/**
 * `token-instagram [--slug …] [--emitido AAAA-MM-DD]`: la caducidad del token de Instagram (~60 días).
 *  - Sin `--emitido`: muestra, para cada servidor con cola de aprobación, la fecha de emisión anotada y los
 *    días que quedan; avisa si NO hay fecha (sin ella el panel no puede avisar de la caducidad).
 *  - Con `--emitido`: anota (o corrige) la fecha en la que se emitió/renovó el token. No hace falta ningún
 *    secreto: solo cambia esa fecha. Con varios servidores hay que indicar `--slug`.
 */
export async function comandoTokenInstagram(e: EntornoCli, a: Argumentos): Promise<void> {
  const slug = texto(a, "slug");
  const emitido = texto(a, "emitido");
  const todos = await e.bd.select().from(servidoresMcp);
  const colas = todos.filter((f) => f.tipo === "approval-queue" && (slug ? f.slug === slug : true));
  if (colas.length === 0) {
    throw new Error(
      slug
        ? `No hay ningún servidor con la dirección corta «${slug}».`
        : "Todavía no hay ningún servidor registrado (comando «servidor»).",
    );
  }
  const estado = (f: (typeof colas)[number]) => {
    const dias = diasRestantesToken(f.tokenExternoEmitidoEn);
    return dias === null
      ? `«${f.nombre}» (${f.slug}): SIN fecha de emisión anotada → el panel NO avisará de la caducidad. Anótala con --emitido AAAA-MM-DD.`
      : `«${f.nombre}» (${f.slug}): token emitido el ${f.tokenExternoEmitidoEn} → ${dias === 0 ? "CADUCADO o caduca hoy" : `caduca en ${dias} días`}.`;
  };

  if (emitido === undefined) {
    for (const f of colas) e.decir(estado(f));
    return;
  }
  if (!fechaEmisionValida(emitido))
    throw new Error("La fecha debe ser AAAA-MM-DD y existir (p. ej. 2026-12-01).");
  if (Date.parse(`${emitido}T00:00:00Z`) > Date.now() + 86_400_000) {
    throw new Error("La fecha de emisión no puede ser futura.");
  }
  if (colas.length > 1) throw new Error("Hay varios servidores: indica cuál con --slug.");
  const f = colas[0]!;
  await e.bd
    .update(servidoresMcp)
    .set({ tokenExternoEmitidoEn: emitido })
    .where(eq(servidoresMcp.id, f.id));
  await anotar(e.bd, {
    actor: "sistema",
    accion: "servidor.token_emitido",
    propietario: f.propietario,
    servidor: f.id,
  });
  e.decir(`✓ Fecha anotada. ${estado({ ...f, tokenExternoEmitidoEn: emitido })}`);
  e.decir(
    "Recuerda: la fecha es la de emisión o renovación del token EN META; el token en sí vive en el .env del MCP.",
  );
}

/**
 * `restablecer-clave --correo … [--clave-file …] [--quitar-2fa]`: EMERGENCIA, cuando el titular ha perdido
 * la contraseña. Solo se puede ejecutar con acceso al servidor (dentro del contenedor del panel), que ya es
 * el nivel de control más alto: no abre ninguna puerta nueva. Solo vale para el TITULAR (el resto de personas
 * usarán la recuperación por correo, doc 20).
 *  - Guarda el hash argon2id de la nueva contraseña (mínimo 12 caracteres; se pide dos veces).
 *  - Cierra TODAS las sesiones abiertas del titular.
 *  - Con `--quitar-2fa` desactiva también el 2FA (para quien perdió el móvil y los códigos de recuperación):
 *    el panel le exigirá activarlo de nuevo al entrar. Sin esa opción el 2FA se conserva.
 *  - Queda en la auditoría (sin contraseñas). No dice si el correo existe más de lo necesario.
 */
export async function comandoRestablecerClave(e: EntornoCli, a: Argumentos): Promise<void> {
  const correo = exigir(a, "correo").trim().toLowerCase();
  const [persona] = await e.bd.select().from(user).where(eq(user.email, correo));
  if (!persona || persona.rol !== "owner") {
    throw new Error(
      "No hay un titular con ese correo. Este comando solo restablece la contraseña del titular.",
    );
  }
  const fichero = texto(a, "clave-file");
  const nueva = await e.secreto(
    `Nueva Contraseña del titular (mínimo ${LONGITUD_MINIMA_CONTRASENA} caracteres)`,
    fichero,
  );
  if (fichero === undefined) {
    const repetida = await e.secreto("Repite la nueva Contraseña", undefined);
    if (repetida !== nueva)
      throw new Error("Las dos contraseñas no coinciden: no se ha cambiado nada.");
  }
  if (nueva.length < LONGITUD_MINIMA_CONTRASENA) {
    throw new Error(
      `La contraseña debe tener al menos ${LONGITUD_MINIMA_CONTRASENA} caracteres: no se ha cambiado nada.`,
    );
  }
  if (nueva.length > 128) throw new Error("La contraseña es demasiado larga (máximo 128).");

  const quitar2fa = a.opciones["quitar-2fa"] === true;
  const hash = await hashContrasena(nueva);
  await e.bd.transaction(async (tx) => {
    const cuentas = await tx
      .update(account)
      .set({ password: hash })
      .where(and(eq(account.userId, persona.id), eq(account.providerId, "credential")))
      .returning({ id: account.id });
    if (cuentas.length === 0)
      throw new Error("El titular no tiene contraseña propia que restablecer.");
    await tx.delete(session).where(eq(session.userId, persona.id));
    if (quitar2fa) {
      await tx.delete(twoFactor).where(eq(twoFactor.userId, persona.id));
      await tx.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, persona.id));
    }
  });
  await anotar(e.bd, {
    actor: "sistema",
    accion: quitar2fa ? "titular.restablecer_clave_sin_2fa" : "titular.restablecer_clave",
    propietario: persona.id,
  });
  e.decir("✓ Contraseña restablecida. Se han cerrado todas las sesiones abiertas.");
  e.decir(
    quitar2fa
      ? "✓ 2FA desactivado: al entrar, el panel te pedirá activarlo de nuevo (Ajustes → Mi cuenta). Guarda los nuevos códigos de recuperación."
      : "El 2FA se conserva: entra con la nueva contraseña y tu código.",
  );
  e.decir(
    "Si el panel te dice que hay demasiados intentos, espera unos minutos o reinícialo (docker compose restart panel).",
  );
}

/**
 * `servidor --nombre … --slug … --url-admin … [--token-file …] [--url-mcp … [--mcp-token-file …]]
 *           [--token-emitido AAAA-MM-DD] [--sin-comprobar]`:
 * da de alta (o actualiza) un servidor MCP con cola de aprobación del titular. Antes de guardar, comprueba que
 * el servidor responde con ese token y que dice ser de tipo `approval-queue` (salvo `--sin-comprobar`).
 * `--url-mcp` (la dirección interna del propio MCP, la de los agentes) y su `MCP_AUTH_TOKEN` son los que usa
 * el GATEWAY; se comprueba que el MCP está vivo y que acepta ese token.
 */
export async function comandoServidor(e: EntornoCli, a: Argumentos): Promise<void> {
  const nombre = exigir(a, "nombre");
  const slug = exigir(a, "slug");
  const urlAdmin = exigir(a, "url-admin");
  const [titular] = await e.bd.select().from(user).where(eq(user.rol, "owner"));
  if (!titular) throw new Error("Todavía no hay titular: ejecuta primero el comando «titular»");
  const urlMcp = texto(a, "url-mcp");
  const tokenAdmin = await e.secreto("ADMIN_TOKEN del servidor MCP", texto(a, "token-file"));
  // El token del MCP solo se pide si se da su dirección (sin gateway no hace falta).
  const tokenMcp =
    urlMcp !== undefined
      ? await e.secreto("MCP_AUTH_TOKEN del servidor MCP", texto(a, "mcp-token-file"))
      : undefined;

  // Mismas reglas que al guardar, ANTES de llamar a nadie: así un dato mal escrito falla con un mensaje claro.
  const datos = {
    propietario: titular.id,
    nombre,
    slug,
    urlAdmin,
    tokenAdmin,
    ...(texto(a, "token-emitido") ? { tokenExternoEmitidoEn: texto(a, "token-emitido") } : {}),
    ...(urlMcp !== undefined && tokenMcp !== undefined ? { urlMcp, tokenMcp } : {}),
  };
  validarDatosServidorCola(datos);

  if (a.opciones["sin-comprobar"] !== true) {
    try {
      const m = await comprobarManifiesto(urlAdmin, tokenAdmin, e.fetchMcp);
      e.decir(`✓ El servidor responde: ${m.nombre} ${m.version} (contrato ${m.contrato}).`);
    } catch (err) {
      const motivo =
        err instanceof ErrorComprobacion && err.motivo === "not_approval_queue"
          ? err.detalle
          : "no responde o rechaza el token";
      throw new Error(
        `No se pudo comprobar el servidor (${motivo}). Revisa la dirección interna y el ADMIN_TOKEN, ` +
          `o usa --sin-comprobar si todavía no está en marcha.`,
      );
    }
  }

  if (urlMcp !== undefined && tokenMcp !== undefined && a.opciones["sin-comprobar"] !== true) {
    await comprobarEndpoint(e, urlMcp, tokenMcp);
  }

  const r = await registrarServidorCola(e.bd, e.boveda, datos);
  await anotar(e.bd, {
    actor: "sistema",
    accion: r.creado ? "servidor.registrar" : "servidor.actualizar",
    propietario: titular.id,
    servidor: r.id,
  });
  e.decir(
    r.creado
      ? `✓ Servidor «${nombre}» registrado (id ${r.id}).`
      : `✓ Servidor «${nombre}» actualizado.`,
  );
}

/** Comprueba el endpoint MCP del servidor (el de los agentes) ANTES de guardarlo (`mcp/comprobacionAlta.ts`). */
async function comprobarEndpoint(e: EntornoCli, urlMcp: string, tokenMcp: string): Promise<void> {
  try {
    await comprobarEndpointMcp(urlMcp, tokenMcp, e.fetchMcp);
    e.decir("✓ El endpoint MCP está vivo y acepta el token.");
  } catch (err) {
    const motivo = err instanceof ErrorComprobacion ? err.detalle : "no responde";
    throw new Error(
      `No se pudo comprobar el endpoint MCP (${motivo}). Revisa --url-mcp (dirección interna del MCP, p. ej. ` +
        `http://nombre-del-contenedor:3000) y el MCP_AUTH_TOKEN, o usa --sin-comprobar.`,
    );
  }
}

/**
 * `verificar-declaraciones [--correo <correo>]`: recorre el registro sellado de declaraciones de confianza y comprueba
 * que ninguna fila falta, se ha cambiado o se ha reordenado (doc 12 §4). Sale con error si encuentra algo.
 */
export async function comandoVerificarDeclaraciones(e: EntornoCli, a: Argumentos): Promise<void> {
  if (!e.claveSello) throw new Error("Falta la clave de sellado (BETTER_AUTH_SECRET)");
  const correo = texto(a, "correo")?.trim().toLowerCase();
  let usuario: string | undefined;
  if (correo) {
    const [persona] = await e.bd.select({ id: user.id }).from(user).where(eq(user.email, correo));
    if (!persona) throw new Error(`No hay ninguna cuenta con el correo ${correo}`);
    usuario = persona.id;
  }
  const r = await verificarCadena(e.bd, e.claveSello, usuario);
  e.decir(`Declaraciones revisadas: ${r.revisadas}${correo ? ` (cuenta ${correo})` : ""}`);
  if (r.ok) {
    e.decir(
      "✓ La cadena de sellos está íntegra: no falta, ni se ha cambiado ni reordenado ninguna declaración.",
    );
    return;
  }
  for (const p of r.problemas) {
    const que = {
      sello: "sello inválido (fila alterada)",
      enlace: "enlace roto con la anterior",
      hueco: "falta una fila (hueco)",
    }[p.motivo];
    e.decir(`✗ persona ${p.usuario}, posición ${p.secuencia}: ${que}`);
  }
  throw new Error(`La cadena de declaraciones NO es íntegra (${r.problemas.length} problema/s).`);
}

export const AYUDA = `Administración de JHesclusa

Uso:
  node dist-scripts/sembrar.mjs titular  --correo <correo> --nombre <nombre> [--clave-file <ruta>]
  node dist-scripts/sembrar.mjs token-instagram [--slug <slug>] [--emitido AAAA-MM-DD]
  node dist-scripts/sembrar.mjs verificar-declaraciones [--correo <correo>]
  node dist-scripts/sembrar.mjs restablecer-clave --correo <correo del titular> [--clave-file <ruta>] [--quitar-2fa]
  node dist-scripts/sembrar.mjs servidor --nombre <nombre> --slug <slug> --url-admin <url interna>
                                         [--token-file <ruta>] [--url-mcp <url interna del MCP>]
                                         [--mcp-token-file <ruta>] [--token-emitido AAAA-MM-DD] [--sin-comprobar]

Si no das --clave-file / --token-file / --mcp-token-file, el secreto se pide por teclado SIN mostrarlo.
«restablecer-clave» es la EMERGENCIA si pierdes la contraseña (solo el titular): cierra todas las sesiones y,
con --quitar-2fa, también desactiva el 2FA (si perdiste el móvil y los códigos de recuperación).
«token-instagram» muestra cuándo caduca el token de Instagram (~60 días) y, con --emitido, anota la fecha en
que lo emitiste o renovaste en Meta (sin pedir ningún secreto).
«verificar-declaraciones» comprueba que el registro de declaraciones de confianza no ha sido manipulado (solo lee).
Los comandos son seguros de repetir.`;
