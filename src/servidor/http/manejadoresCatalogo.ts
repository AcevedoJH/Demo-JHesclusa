/**
 * Catálogo de servidores de la PLATAFORMA (F6 · 6.3, doc 37 §5):
 *   - `GET /catalog`                 lo que se puede activar (hoy, el servidor multiuso) y si la persona ya tiene alguno.
 *   - `POST /catalog/:id/activate`   crea un servidor multiuso NUEVO de la persona (un perfil en el MCP) con el
 *                                    nombre que ella elige. Se puede repetir: dos negocios = dos servidores.
 *
 * Por qué no hay «declaración de confianza» aquí: el servidor lo opera el titular (doc 12). Por qué lo puede hacer
 * cualquier persona y no solo el titular: no hay direcciones internas ni secretos en juego (los pone el panel con su
 * credencial de servicio); aun así cuenta como llamada al servidor (límite por persona) y exige la sesión COMPLETA
 * (una cuenta suspendida o bloqueada no crea nada nuevo).
 *
 * Los módulos (Instagram, correo…) se eligen DESPUÉS, al configurar el servidor (6.4): por eso la categoría de la
 * sección del menú empieza en «otros» y 6.4 la ajustará.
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

/** Identificador del servidor multiuso en el catálogo. */
export const ID_CATALOGO_MULTIUSO = "multiuso";

// El nombre se valida a fondo en `crearServidorMultiuso` (1–40 caracteres, sin controles ni bidi); aquí solo un tope.
const Alta = z.object({ name: z.string().max(200) }).strict();

/** `GET /catalog`: las secciones del catálogo. Sin el servicio del MCP dado de alta no se ofrece nada que activar. */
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

/** `POST /catalog/:id/activate` con `{ name }`: crea el servidor y lo devuelve (`201`, como `POST /servers`). */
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
  // Primer estado ya al crear: el servidor aparece «en línea» sin esperar a la comprobación periódica.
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
