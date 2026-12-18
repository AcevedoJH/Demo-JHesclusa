/**
 * Catalogue of PLATFORM servers:
 *   - `GET /catalog`                 what can be activated (today, the multipurpose server) and whether the person already has any.
 *   - `POST /catalog/:id/activate`   creates a NEW multipurpose server for the person (a profile in the MCP) with the
 *                                    name they choose. It can be repeated: two businesses = two servers.
 *
 * Why there is no "trust declaration" here: the server is operated by the owner. Why anybody can do it
 * and not only the owner: no internal addresses or secrets are involved (the panel supplies them with its service
 * credential); it still counts as a call to the server (per-person limit) and requires the FULL session
 * (a suspended or blocked account creates nothing new).
 *
 * The modules (Instagram, email…) are chosen AFTER, when configuring the server: that is why the category of the
 * menu section starts as "other" and is adjusted later.
 */
import { z } from "zod";
import { anotar } from "../auditoria";
import { servidoresMcp } from "../bd/esquema";
import { servidoresMultiusoDe, crearServidorMultiuso } from "../mcp/servidorMultiuso";
import { obtenerServicioMcp, SLUG_MULTIUSO } from "../mcp/servicioMcp";
import { comprobarServidor } from "../mcp/salud";
import { eq } from "drizzle-orm";
import { exigirSesion, ipDe, json, leerJson, type Parametros, type Servidor } from "./contexto";
import { noEncontrado } from "./errores";
import { limitarLlamadasAlServidor } from "./limiteUpstream";
import { MAX_SERVIDORES_POR_PERSONA, servidorAApi } from "./manejadoresServidores";

/** Identifier of the multipurpose server in the catalogue. */
export const ID_CATALOGO_MULTIUSO = "multiuso";

// The name is validated thoroughly in `crearServidorMultiuso` (1–40 characters, no control or bidi characters); here only a cap.
const Alta = z.object({ name: z.string().max(200) }).strict();

/** `GET /catalog`: the catalogue sections. Without the MCP service registered, nothing is offered to activate. */
export async function catalogoListar(req: Request, srv: Servidor): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  const servicio = await obtenerServicioMcp(srv.bd, SLUG_MULTIUSO);
  if (!servicio) return json({ sections: [] });
  const propios = await servidoresMultiusoDe(srv, idUsuario);
  return json({
    sections: [
      {
        id: "multiuso",
        title: { es: "Multiuso (configurable)", en: "Multi-purpose (configurable)" },
        servers: [
          {
            id: ID_CATALOGO_MULTIUSO,
            name: "Servidor multiuso",
            description: {
              es: "Un servidor de la plataforma que configuras a tu gusto: eliges módulos y tu agente solo ve las herramientas que actives. Sin añadir servidores externos.",
              en: "A platform server you configure to your taste: choose modules and your agent only sees the tools you turn on. No external servers needed.",
            },
            activated: propios.length > 0,
            configurable: true,
            example: false,
          },
        ],
      },
    ],
  });
}

/** `POST /catalog/:id/activate` with `{ name }`: creates the server and returns it (`201`, like `POST /servers`). */
export async function catalogoActivar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  limitarLlamadasAlServidor(srv, idUsuario);
  if (p.id !== ID_CATALOGO_MULTIUSO) throw noEncontrado();
  const cuerpo = await leerJson(req, Alta);

  const { id } = await crearServidorMultiuso(
    srv,
    { propietario: idUsuario, nombre: cuerpo.name, categoria: "otros" },
    MAX_SERVIDORES_POR_PERSONA,
  );
  const [fila] = await srv.bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, id));
  if (!fila) throw noEncontrado();
  // First state already on creation: the server shows as "online" without waiting for the periodic check.
  const alDia = await comprobarServidor(srv, fila);
  await anotar(srv.bd, {
    actor: idUsuario,
    propietario: idUsuario,
    accion: "servidor.registrar",
    servidor: id,
    detalles: { slug: alDia.slug, tipo: alDia.tipo, via: "catalogo" },
    ip: ipDe(req),
  });
  return json(
    servidorAApi(alDia),
    201,
    new Headers({ etag: `"${alDia.version}"`, location: `/api/v1/servers/${id}` }),
  );
}
