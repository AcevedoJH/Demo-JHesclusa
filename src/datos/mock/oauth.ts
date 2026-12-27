/**
 * SAMPLE OAuth connections (mock): what ChatGPT asks for, the decision and the list of connections with "Revoke".
 * No network: it lets the screens be seen and tested without a server.
 */
import { ErrorFuente } from "../errores";
import type { FuenteOauth } from "../fuente";
import type { ConexionOauth } from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

export interface OpcionesOauthMock {
  latenciaMs?: number;
  /** `true` by default (the section is shown); `false` = OAuth server off. */
  activo?: boolean;
  /** To test the "2FA missing" notice. */
  dosFactoresOk?: boolean;
  /** To test the empty list ("you have not connected any agent"). */
  sinConexiones?: boolean;
  ahora?: () => Date;
}

export function crearFuenteOauthMock(opciones: OpcionesOauthMock = {}): FuenteOauth {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const activo = opciones.activo ?? true;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  const t0 = reloj().getTime();
  const iso = (ms: number) => new Date(ms).toISOString();
  let conexiones: ConexionOauth[] = opciones.sinConexiones
    ? []
    : [
        {
          id: "c-chatgpt",
          aplicacion: "ChatGPT",
          dominio: "chatgpt.com",
          servidorNombre: "Instagram RecuperaFit",
          alcances: ["mcp:read", "mcp:propose"],
          creadaEn: iso(t0 - 5 * 86_400_000),
          ultimoUso: iso(t0 - 3_600_000),
          revocadaEn: null,
        },
        {
          id: "c-antigua",
          aplicacion: "ChatGPT",
          dominio: "chatgpt.com",
          servidorNombre: "Instagram RecuperaFit",
          alcances: ["mcp:read"],
          creadaEn: iso(t0 - 40 * 86_400_000),
          ultimoUso: iso(t0 - 30 * 86_400_000),
          revocadaEn: iso(t0 - 20 * 86_400_000),
        },
      ];
  return {
    async ver(consulta) {
      await esperar();
      if (!new URLSearchParams(consulta).get("client_id")) throw new ErrorFuente("validacion");
      return {
        aplicacion: { nombre: "ChatGPT", dominio: "chatgpt.com" },
        servidor: {
          id: "s-ig",
          nombre: "Instagram RecuperaFit",
          slug: "instagram",
          origen: "platform",
          host: null,
          conCola: true,
          grupos: [
            {
              id: "instagram",
              nombre: "Instagram",
              herramientas: [
                {
                  nombre: "get_scheduled_post_status",
                  descripcion: "Consulta el estado de una publicación programada.",
                  soloLectura: true,
                },
                {
                  nombre: "schedule_instagram_post",
                  descripcion: "Propone una publicación de Instagram para que la apruebes.",
                  soloLectura: false,
                },
              ],
            },
          ],
        },
        alcances: ["mcp:read", "mcp:propose"],
        dosFactoresOk: opciones.dosFactoresOk ?? true,
      };
    },
    async decidir(consulta, aceptar, alcances) {
      await esperar();
      if (aceptar && (opciones.dosFactoresOk ?? true) === false) throw new ErrorFuente("prohibido");
      if (aceptar && alcances && alcances.length === 0) throw new ErrorFuente("validacion");
      const retorno = new URL("https://chatgpt.com/connector/oauth/retorno");
      retorno.searchParams.set("state", new URLSearchParams(consulta).get("state") ?? "");
      if (aceptar) {
        retorno.searchParams.set("code", "codigo-de-ejemplo");
        conexiones = [
          {
            id: `c-${conexiones.length + 1}`,
            aplicacion: "ChatGPT",
            dominio: "chatgpt.com",
            servidorNombre: "Instagram RecuperaFit",
            alcances: alcances ?? ["mcp:read", "mcp:propose"],
            creadaEn: iso(reloj().getTime()),
            ultimoUso: null,
            revocadaEn: null,
          },
          ...conexiones,
        ];
      } else retorno.searchParams.set("error", "access_denied");
      return retorno.toString();
    },
    async conexiones() {
      await esperar();
      return { activo, items: structuredClone(conexiones) };
    },
    async revocar(id) {
      await esperar();
      const hay = conexiones.some((c) => c.id === id);
      if (!hay) throw new ErrorFuente("no_existe");
      conexiones = conexiones.map((c) =>
        c.id === id && !c.revocadaEn ? { ...c, revocadaEn: iso(reloj().getTime()) } : c,
      );
    },
    async borrar(id) {
      await esperar();
      const c = conexiones.find((x) => x.id === id);
      if (!c) throw new ErrorFuente("no_existe");
      if (!c.revocadaEn) throw new ErrorFuente("estado");
      conexiones = conexiones.filter((x) => x.id !== id);
    },
  };
}
