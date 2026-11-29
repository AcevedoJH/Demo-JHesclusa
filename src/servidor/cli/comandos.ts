/**
 * Los comandos de administración, como funciones PURAS respecto a su entorno (reciben la base de datos,
 * la bóveda y cómo pedir un secreto), para poder probarlos con PGlite sin tocar nada real.
 * El archivo `scripts/sembrar.ts` solo los conecta con la base de datos y el teclado de verdad.
 */
import { eq } from "drizzle-orm";
import { anotar } from "../auditoria";
import type { Auth } from "../auth/auth";
import { sembrarTitular } from "../auth/siembra";
import { user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { ClienteCola } from "../mcp/clienteCola";
import { registrarServidorCola } from "../mcp/registro";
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
 * `servidor --nombre … --slug … --url-admin … [--token-file …] [--token-emitido AAAA-MM-DD] [--sin-comprobar]`:
 * da de alta (o actualiza) un servidor MCP con cola de aprobación del titular. Antes de guardar, comprueba que
 * el servidor responde con ese token y que dice ser de tipo `approval-queue` (salvo `--sin-comprobar`).
 */
export async function comandoServidor(e: EntornoCli, a: Argumentos): Promise<void> {
  const nombre = exigir(a, "nombre");
  const slug = exigir(a, "slug");
  const urlAdmin = exigir(a, "url-admin");
  const [titular] = await e.bd.select().from(user).where(eq(user.rol, "owner"));
  if (!titular) throw new Error("Todavía no hay titular: ejecuta primero el comando «titular»");
  const tokenAdmin = await e.secreto("ADMIN_TOKEN del servidor MCP", texto(a, "token-file"));

  if (a.opciones["sin-comprobar"] !== true) {
    try {
      const m = await new ClienteCola(
        { urlBase: urlAdmin.replace(/\/+$/, ""), token: tokenAdmin },
        e.fetchMcp,
      ).manifiesto(5000);
      if (!m.capabilities.includes("approval-queue")) {
        throw new Error(`El servidor «${m.name}» no declara la capacidad approval-queue`);
      }
      e.decir(`✓ El servidor responde: ${m.name} ${m.version} (contrato ${m.contract_version}).`);
    } catch (err) {
      const motivo =
        err instanceof Error && !("status" in err) ? err.message : "no responde o rechaza el token";
      throw new Error(
        `No se pudo comprobar el servidor (${motivo}). Revisa la dirección interna y el ADMIN_TOKEN, ` +
          `o usa --sin-comprobar si todavía no está en marcha.`,
      );
    }
  }

  const r = await registrarServidorCola(e.bd, e.boveda, {
    propietario: titular.id,
    nombre,
    slug,
    urlAdmin,
    tokenAdmin,
    ...(texto(a, "token-emitido") ? { tokenExternoEmitidoEn: texto(a, "token-emitido") } : {}),
  });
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

export const AYUDA = `Administración de JAHesclusa

Uso:
  node dist-scripts/sembrar.mjs titular  --correo <correo> --nombre <nombre> [--clave-file <ruta>]
  node dist-scripts/sembrar.mjs servidor --nombre <nombre> --slug <slug> --url-admin <url interna>
                                         [--token-file <ruta>] [--token-emitido AAAA-MM-DD] [--sin-comprobar]

Si no das --clave-file / --token-file, el secreto se pide por teclado SIN mostrarlo.
Los dos comandos son seguros de repetir.`;
