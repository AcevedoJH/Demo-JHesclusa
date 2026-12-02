/**
 * «Mis declaraciones» (BE-6, paso 6.7): lo que la persona firmó al añadir o reconfirmar servidores externos.
 * Solo lectura y solo las SUYAS. El registro no se borra nunca (aunque quite el servidor: queda `revoked_at`),
 * y la exportación incluye el sello de cada fila y si su cadena está intacta, para poder demostrarlo.
 */
import { desc, eq } from "drizzle-orm";
import { declaracionesConfianza } from "../bd/esquema";
import { textoDeclaracion } from "@/contenido/declaracionConfianza";
import { verificarCadena, type FilaDeclaracion } from "../confianza/sello";
import { exigirSesion, json, type Servidor } from "./contexto";
import type { Idioma } from "@/lib/preferencias";

/** Tope de seguridad: nadie llega a esto (hay un máximo de externos por persona), pero la consulta queda acotada. */
const MAX_FILAS = 1000;

/** Versión y idioma de `texto_version` (`<versión>/<idioma>`). */
function partesTexto(textoVersion: string): { version: string; idioma: Idioma } | null {
  const [version, idioma] = textoVersion.split("/");
  return version && (idioma === "es" || idioma === "en") ? { version, idioma } : null;
}

/** Lo que se enseña en la lista (sin IP, agente ni sellos: eso va en la exportación). */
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

/** `GET /trust-declarations`: mis declaraciones, de la más reciente a la más antigua (con las revocadas). */
export async function declaracionesListar(req: Request, srv: Servidor): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  const filas = await filasDe(srv, idUsuario);
  return json({ items: filas.map(declaracionAApi), next_cursor: null });
}

/**
 * `GET /trust-declarations/export`: todo el registro propio, con el texto exacto que se aceptó, la IP y el
 * agente que se guardaron, el sello de cada fila y el resultado de comprobar la cadena. Es un derecho de acceso
 * (RGPD art. 15) y a la vez la prueba de la declaración.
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
