/**
 * "My declarations": what the person signed when adding or re-confirming external servers.
 * Read-only and only THEIR OWN. The record is never deleted (even if they remove the server: `revoked_at` remains),
 * and the export includes each row's seal and whether its chain is intact, so it can be proven.
 */
import { desc, eq } from "drizzle-orm";
import { declaracionesConfianza } from "../bd/esquema";
import { textoDeclaracion } from "@/contenido/declaracionConfianza";
import { verificarCadena, type FilaDeclaracion } from "../confianza/sello";
import { exigirSesion, json, type Servidor } from "./contexto";
import type { Idioma } from "@/lib/preferencias";

/** Safety cap: nobody reaches this (there is a maximum of external servers per person), but the query stays bounded. */
const MAX_FILAS = 1000;

/** Version and language of `texto_version` (`<version>/<language>`). */
function partesTexto(textoVersion: string): { version: string; idioma: Idioma } | null {
  const [version, idioma] = textoVersion.split("/");
  return version && (idioma === "es" || idioma === "en") ? { version, idioma } : null;
}

/** What is shown in the list (without IP, agent or seals: those go in the export). */
function declaracionAApi(f: FilaDeclaracion) {
  return {
    id: f.id,
    sequence: f.secuencia,
    server_id: f.servidorId,
    server_name: f.servidorNombre,
    host: f.host,
    url: f.urlCanonica,
    text_version: f.textoVersion,
    terms_version: f.terminosVersion,
    confirmed_with: f.confirmadoCon,
    reason: f.motivo,
    accepted_at: f.aceptadaEn.toISOString(),
    revoked_at: f.revocadaEn ? f.revocadaEn.toISOString() : null,
  };
}

async function filasDe(srv: Servidor, usuario: string): Promise<FilaDeclaracion[]> {
  return srv.bd
    .select()
    .from(declaracionesConfianza)
    .where(eq(declaracionesConfianza.usuario, usuario))
    .orderBy(desc(declaracionesConfianza.secuencia))
    .limit(MAX_FILAS);
}

/** `GET /trust-declarations`: my declarations, newest to oldest (including revoked ones). */
export async function declaracionesListar(req: Request, srv: Servidor): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  const filas = await filasDe(srv, idUsuario);
  return json({ items: filas.map(declaracionAApi), next_cursor: null });
}

/**
 * `GET /trust-declarations/export`: the person's whole record, with the exact text accepted, the IP and
 * agent stored, each row's seal and the result of checking the chain. It is a right of access
 * (GDPR art. 15) and at the same time the proof of the declaration.
 */
export async function declaracionesExportar(req: Request, srv: Servidor): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  const filas = (await filasDe(srv, idUsuario)).reverse();
  const cadena = await verificarCadena(srv.bd, srv.claveSello, idUsuario);
  return json({
    exported_at: new Date().toISOString(),
    chain_ok: cadena.ok,
    declarations: filas.map((f) => {
      const p = partesTexto(f.textoVersion);
      const texto = p ? textoDeclaracion(p.idioma, p.version) : null;
      return {
        ...declaracionAApi(f),
        text_sha256: f.textoSha256,
        text: texto,
        tools_fingerprint: f.huellaHerramientas,
        ip: f.ip,
        user_agent: f.userAgent,
        previous_seal: f.selloPrevio,
        seal: f.recordHmac,
      };
    }),
  });
}
