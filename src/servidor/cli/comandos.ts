/**
 * The administration commands, as PURE functions with respect to their environment (they receive the database,
 * the vault and how to ask for a secret), so they can be tested with PGlite without touching anything real.
 * The file `scripts/sembrar.ts` only connects them with the real database and keyboard.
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
import { ClienteMultiuso, type EstadoMcp } from "../mcp/clienteMultiuso";
import {
  anotarFechaRotacion,
  clienteDelServicio,
  obtenerServicioMcp,
  registrarServicioMcp,
  SLUG_MULTIUSO,
  validarDatosServicioMcp,
} from "../mcp/servicioMcp";
import { registrarServidorCola, validarDatosServidorCola } from "../mcp/registro";
import { diasRestantesToken, fechaEmisionValida } from "../mcp/tokenExterno";
import type { Boveda } from "../secretos/boveda";
import { exigir, texto, type Argumentos } from "./argumentos";

export interface EntornoCli {
  bd: Bd;
  boveda: Boveda;
  /** Asks for a secret: from a file (`--clave-file`) or, if none was given, from the keyboard without showing it. */
  secreto(etiqueta: string, ficheroOpcional: string | undefined): Promise<string>;
  /** Creates the sign-in library with sign-ups OPEN (only to seed the owner). */
  authConAltas(): Auth;
  /** Writes a line for whoever runs the script. */
  decir(linea: string): void;
  /** Key sealing the declarations (derived from `BETTER_AUTH_SECRET`); only `verificar-declaraciones` uses it. */
  claveSello?: Buffer;
  /** `fetch` to check the MCP (replaced in tests). */
  fetchMcp?: typeof fetch;
}

/** `titular --correo … --nombre … [--clave-file …]`: creates the owner's account (only once). */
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
 * `token-instagram [--slug …] [--emitido YYYY-MM-DD]`: the Instagram token's expiry (~60 days).
 *  - Without `--emitido`: shows, for each server with an approval queue, the recorded issue date and the
 *    days left; warns if there is NO date (without it the panel cannot warn about expiry).
 *  - With `--emitido`: records (or corrects) the date on which the token was issued/renewed. No secret is
 *    needed: only that date changes. With several servers `--slug` must be given.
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

/** Readable lines with the state the MCP reports about its administration token and what it has in flight. */
function describirEstadoMcp(est: EstadoMcp): string[] {
  const t = est.admin_token;
  const l: string[] = [];
  l.push(
    t.rotated_at === null
      ? "MCP: no tiene anotada la fecha del token de administración (ADMIN_TOKEN_ROTATED_AT)."
      : `MCP: token de administración de ${t.age_days} días (plazo ${t.max_age_days})${t.overdue ? " → HAY QUE ROTARLO" : ""}.`,
  );
  if (t.next_configured)
    l.push(
      t.next_stale
        ? "MCP: rotación A MEDIAS (hay ADMIN_TOKEN_NEXT desde hace tiempo): termina el cambio."
        : "MCP: rotación en curso (acepta el token actual y el siguiente).",
    );
  const v = est.in_flight;
  l.push(
    `MCP: envíos en vuelo ahora: ${v.total} (Instagram ${v.instagram}, webhook ${v.webhook}, correo ${v.email}).` +
      (v.total > 0 ? " NO reinicies el MCP hasta que sea 0." : " Es seguro reiniciar el MCP."),
  );
  return l;
}

/**
 * `rotar-token-mcp [--estado] [--solo-fecha] [--rotado YYYY-MM-DD] [--clave-file …]
 *                  [--url-admin … --url-mcp …] [--sin-comprobar]`:
 * registers or ROTATES the multipurpose MCP's master secret (its `ADMIN_TOKEN`), every 30 days.
 *  - `--estado`: only shows the recorded date and what the MCP says (including in-flight sends). It changes nothing.
 *  - `--solo-fecha --rotado …`: corrects the recorded date without touching the secret (e.g. to remove the "no date" notice).
 *  - Without those options: asks for the NEW secret (by keyboard or `--clave-file`), checks that the MCP already accepts it
 *    (so it is first set as `ADMIN_TOKEN_NEXT` or `ADMIN_TOKEN`) and only then stores it encrypted.
 *    If the service does not exist yet, `--url-admin` and `--url-mcp` are needed.
 */
export async function comandoRotarTokenMcp(e: EntornoCli, a: Argumentos): Promise<void> {
  const fila = await obtenerServicioMcp(e.bd, SLUG_MULTIUSO);
  const rotado = texto(a, "rotado");
  const peticionar = e.fetchMcp;

  if (a.opciones["estado"] === true) {
    if (!fila) throw new Error("Todavía no hay servicio MCP multiuso dado de alta.");
    e.decir(`Panel: fecha anotada del token de administración: ${fila.rotadoEn ?? "SIN anotar"}.`);
    for (const l of describirEstadoMcp(
      await clienteDelServicio(e.boveda, fila, peticionar).estado(),
    ))
      e.decir(l);
    return;
  }

  if (a.opciones["solo-fecha"] === true) {
    if (rotado === undefined) throw new Error("Falta la opción --rotado AAAA-MM-DD");
    if (!fechaEmisionValida(rotado))
      throw new Error("La fecha debe ser AAAA-MM-DD y existir (p. ej. 2026-12-01).");
    if (Date.parse(`${rotado}T00:00:00Z`) > Date.now() + 86_400_000)
      throw new Error("La fecha no puede ser futura.");
    if (!(await anotarFechaRotacion(e.bd, SLUG_MULTIUSO, rotado)))
      throw new Error("Todavía no hay servicio MCP multiuso dado de alta.");
    await anotar(e.bd, { actor: "sistema", accion: "servicio_mcp.fecha_rotacion" });
    e.decir(`✓ Fecha anotada: ${rotado}. El secreto no se ha tocado.`);
    return;
  }

  const urlAdmin = texto(a, "url-admin") ?? fila?.urlAdmin;
  const urlMcp = texto(a, "url-mcp") ?? fila?.urlMcp;
  if (urlAdmin === undefined || urlMcp === undefined)
    throw new Error("El servicio es nuevo: indica --url-admin y --url-mcp (direcciones internas).");
  const nuevo = await e.secreto(
    "ADMIN_TOKEN NUEVO del MCP multiuso (mín. 32 caracteres)",
    texto(a, "clave-file"),
  );
  const datos = {
    slug: SLUG_MULTIUSO,
    urlAdmin,
    urlMcp,
    secretoMaestro: nuevo,
    ...(rotado !== undefined ? { rotadoEn: rotado } : {}),
  };
  validarDatosServicioMcp(datos);
  if (rotado !== undefined && Date.parse(`${rotado}T00:00:00Z`) > Date.now() + 86_400_000)
    throw new Error("La fecha no puede ser futura.");

  // Before saving: the MCP must already accept the new secret. Otherwise the panel would be left without access.
  let estado: EstadoMcp | null = null;
  if (a.opciones["sin-comprobar"] !== true) {
    try {
      estado = await new ClienteMultiuso(
        { urlBase: urlAdmin.replace(/\/+$/, ""), secretoMaestro: nuevo },
        peticionar,
      ).estado();
    } catch {
      throw new Error(
        "El MCP no acepta ese secreto (o no responde). Ponlo primero en el MCP como ADMIN_TOKEN_NEXT " +
          "(o ADMIN_TOKEN), reinícialo cuando no haya envíos en vuelo, y repite; o usa --sin-comprobar.",
      );
    }
  }
  const r = await registrarServicioMcp(e.bd, e.boveda, datos);
  await anotar(e.bd, {
    actor: "sistema",
    accion: r.creado ? "servicio_mcp.alta" : "servicio_mcp.rotacion",
    referencia: r.id,
  });
  e.decir(
    r.creado
      ? "✓ Servicio MCP multiuso dado de alta."
      : "✓ Secreto maestro rotado y fecha anotada en el panel.",
  );
  if (estado) for (const l of describirEstadoMcp(estado)) e.decir(l);
  e.decir(
    "Siguiente: en el MCP deja SOLO el secreto nuevo como ADMIN_TOKEN (quita ADMIN_TOKEN_NEXT), pon " +
      "ADMIN_TOKEN_ROTATED_AT con la misma fecha y reinicia cuando los envíos en vuelo sean 0.",
  );
}

/**
 * `restablecer-clave --correo … [--clave-file …] [--quitar-2fa]`: EMERGENCY, when the owner has lost
 * the password. It can only be run with access to the server (inside the panel's container), which is already
 * the highest level of control: it opens no new door. It only works for the OWNER (other people
 * use email recovery).
 *  - Stores the argon2id hash of the new password (minimum 12 characters; asked for twice).
 *  - Closes ALL the owner's open sessions.
 *  - With `--quitar-2fa` it also disables 2FA (for someone who lost the phone and the recovery codes):
 *    the panel will require enabling it again on sign-in. Without that option 2FA is kept.
 *  - It is left in the audit trail (without passwords). It does not reveal whether the email exists beyond what is necessary.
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
 *           [--token-emitido YYYY-MM-DD] [--sin-comprobar]`:
 * registers (or updates) one of the owner's MCP servers with an approval queue. Before saving, it checks that the
 * server responds with that token and says it is of type `approval-queue` (unless `--sin-comprobar`).
 * `--url-mcp` (the MCP's own internal address, the agents' one) and its `MCP_AUTH_TOKEN` are what the
 * GATEWAY uses; it is checked that the MCP is alive and accepts that token.
 */
export async function comandoServidor(e: EntornoCli, a: Argumentos): Promise<void> {
  const nombre = exigir(a, "nombre");
  const slug = exigir(a, "slug");
  const urlAdmin = exigir(a, "url-admin");
  const [titular] = await e.bd.select().from(user).where(eq(user.rol, "owner"));
  if (!titular) throw new Error("Todavía no hay titular: ejecuta primero el comando «titular»");
  const urlMcp = texto(a, "url-mcp");
  const tokenAdmin = await e.secreto("ADMIN_TOKEN del servidor MCP", texto(a, "token-file"));
  // The MCP's token is only asked for if its address is given (without a gateway it is not needed).
  const tokenMcp =
    urlMcp !== undefined
      ? await e.secreto("MCP_AUTH_TOKEN del servidor MCP", texto(a, "mcp-token-file"))
      : undefined;

  // Same rules as when saving, BEFORE calling anybody: so a mistyped value fails with a clear message.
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

/** Checks the server's MCP endpoint (the agents' one) BEFORE saving it (`mcp/comprobacionAlta.ts`). */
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
 * `verificar-declaraciones [--correo <email>]`: walks the sealed register of trust declarations and checks
 * that no row is missing, changed or reordered. It exits with an error if it finds anything.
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
  node dist-scripts/sembrar.mjs rotar-token-mcp [--estado] [--solo-fecha --rotado AAAA-MM-DD]
                                         [--clave-file <ruta>] [--rotado AAAA-MM-DD] [--url-admin <url> --url-mcp <url>]
                                         [--sin-comprobar]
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
«rotar-token-mcp» da de alta o rota el ADMIN_TOKEN del MCP multiuso (cada 30 días): comprueba que el MCP ya acepta
el secreto nuevo, lo guarda cifrado y anota la fecha. Con --estado solo muestra el estado y los envíos en vuelo.
«verificar-declaraciones» comprueba que el registro de declaraciones de confianza no ha sido manipulado (solo lee).
Los comandos son seguros de repetir.`;
