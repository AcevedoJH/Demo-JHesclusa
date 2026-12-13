/**
 * Un MCP MULTIUSO FALSO para las pruebas del cliente: un servidor HTTP de verdad que cumple el contrato del doc 37
 * y que COMPRUEBA el token derivado igual que el MCP real (ámbito = perfil o `service`). Si el cliente enviara otro
 * token (o el maestro tal cual), contesta 403 y la prueba falla.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import {
  AMBITO_SERVICIO,
  FORMATO_PERFIL_MCP,
  derivarTokenAdmin,
} from "@/servidor/mcp/tokenDerivado";

export const MAESTRO_PRUEBA = "k".repeat(40);
export const PERFIL_A = `prf_${"A".repeat(22)}`;
export const PERFIL_B = `prf_${"B".repeat(22)}`;

export interface PeticionVista {
  metodo: string;
  ruta: string;
  autorizacion: string | undefined;
  perfil: string | undefined;
  idioma: string | undefined;
  cuerpo: unknown;
}

export class McpMultiusoFalso {
  readonly peticiones: PeticionVista[] = [];
  /** Respuesta forzada para la siguiente petición (para probar errores). */
  forzar: { status: number; cuerpo?: unknown; cabeceras?: Record<string, string> } | undefined;
  /**
   * `true`: cada alta crea un perfil NUEVO con id propio y solo existen los dados de alta (borrar o rotar uno que no
   * existe da 404), como el MCP real. `false` (por defecto): siempre `PERFIL_A`, para las pruebas del cliente.
   */
  perfilesUnicos = false;
  /** Lo que responde `GET /status` (se cambia en las pruebas de avisos y de rotación). */
  estadoToken = {
    rotated_at: "2026-12-01T00:00:00.000Z" as string | null,
    age_days: 7 as number | null,
    max_age_days: 30,
    overdue: false as boolean | null,
    next_configured: false,
    next_stale: false,
  };
  enVuelo = { total: 0, instagram: 0, webhook: 0, email: 0 };
  readonly perfilesVivos = new Set<string>();
  /** Perfiles pausados por moderación (`POST /profiles/{id}/pause`). */
  readonly pausados = new Set<string>();
  private contador = 0;
  /** Propuestas por perfil (vistas públicas del MCP: `module`, `status`, `version`…), para la cola. */
  readonly trabajos = new Map<string, Record<string, unknown>[]>();
  /** Módulo guardado por perfil (los secretos se «guardan» pero NUNCA se devuelven). */
  readonly modulos = new Map<
    string,
    { id: string; config: Record<string, unknown>; secretos: string[] }[]
  >();
  private servidor: Server | undefined;
  url = "";

  async iniciar(): Promise<void> {
    this.servidor = createServer((req, res) => void this.atender(req, res));
    await new Promise<void>((ok) => this.servidor?.listen(0, "127.0.0.1", ok));
    this.url = `http://127.0.0.1:${(this.servidor.address() as AddressInfo).port}`;
  }

  async cerrar(): Promise<void> {
    this.servidor?.closeAllConnections();
    await new Promise((ok) => this.servidor?.close(ok));
  }

  private json(
    res: ServerResponse,
    status: number,
    cuerpo: unknown,
    extra: Record<string, string> = {},
  ) {
    res.writeHead(status, { "content-type": "application/json", ...extra });
    res.end(JSON.stringify(cuerpo));
  }

  private async atender(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const ruta = new URL(req.url ?? "/", "http://x").pathname;
    const texto = await new Promise<string>((ok) => {
      let t = "";
      req.on("data", (c: Buffer) => (t += c.toString()));
      req.on("end", () => ok(t));
    });
    const perfilCab = req.headers["x-profile-id"];
    const vista: PeticionVista = {
      metodo: req.method ?? "",
      ruta,
      autorizacion: req.headers.authorization,
      perfil: typeof perfilCab === "string" ? perfilCab : undefined,
      idioma: req.headers["accept-language"],
      cuerpo: texto ? (JSON.parse(texto) as unknown) : undefined,
    };
    this.peticiones.push(vista);

    if (this.forzar) {
      const f = this.forzar;
      this.forzar = undefined;
      this.json(res, f.status, f.cuerpo ?? {}, f.cabeceras);
      return;
    }

    // Autenticación: el mismo cálculo de ámbito que el MCP real.
    const enRuta = /^\/profiles\/([^/]+)/.exec(ruta)?.[1];
    const esServicio = ruta === "/status" || ruta === "/profiles";
    const candidato = enRuta ?? vista.perfil;
    const ambito = esServicio
      ? AMBITO_SERVICIO
      : candidato !== undefined && FORMATO_PERFIL_MCP.test(candidato)
        ? candidato
        : AMBITO_SERVICIO;
    const esperado = `Bearer ${derivarTokenAdmin(MAESTRO_PRUEBA, ambito)}`;
    if (vista.autorizacion !== esperado) {
      this.json(res, 403, { error: { code: "forbidden", params: {}, message: "forbidden" } });
      return;
    }

    if (ruta === "/status" && req.method === "GET") {
      this.json(res, 200, { admin_token: this.estadoToken, in_flight: this.enVuelo });
      return;
    }
    if (ruta === "/profiles" && req.method === "POST") {
      if (!this.perfilesUnicos) {
        this.json(res, 201, { profile_id: PERFIL_A, token: "mpm_token_de_agente_de_prueba" });
        return;
      }
      this.contador += 1;
      const id = `prf_${String(this.contador).padStart(22, "X")}`;
      this.perfilesVivos.add(id);
      this.json(res, 201, {
        profile_id: id,
        token: `mpm_agente_${this.contador}_${"t".repeat(30)}`,
      });
      return;
    }
    const m = /^\/profiles\/([^/]+)(\/rotate-token|\/pause|\/resume)?$/.exec(ruta);
    if (m) {
      if (this.perfilesUnicos && !this.perfilesVivos.has(m[1] ?? "")) {
        this.json(res, 404, { error: { code: "not_found", params: {}, message: "nf" } });
        return;
      }
      if ((m[2] === "/pause" || m[2] === "/resume") && req.method === "POST") {
        if (m[2] === "/pause") this.pausados.add(m[1] ?? "");
        else this.pausados.delete(m[1] ?? "");
        this.json(res, 200, { profile_id: m[1], paused: m[2] === "/pause" });
        return;
      }
      if (m[2] === "/rotate-token" && req.method === "POST") {
        this.json(res, 200, { profile_id: m[1], token: "mpm_token_nuevo" });
        return;
      }
      if (!m[2] && req.method === "DELETE") {
        this.perfilesVivos.delete(m[1] ?? "");
        res.writeHead(204);
        res.end();
        return;
      }
    }
    // Como el MCP real: las rutas de un perfil que no existe dan 404 (tras comprobar el token).
    if (
      this.perfilesUnicos &&
      vista.perfil !== undefined &&
      !this.perfilesVivos.has(vista.perfil)
    ) {
      this.json(res, 404, { error: { code: "not_found", params: {}, message: "nf" } });
      return;
    }
    // Cola de propuestas (`/jobs`): lo justo del contrato real (If-Match → 412, webhook/correo no se editan).
    const mj = /^\/jobs(?:\/([^/]+?)(?:\/(approve|reject))?)?$/.exec(ruta);
    if (mj) {
      const lista = this.trabajos.get(vista.perfil ?? "") ?? [];
      if (!mj[1]) {
        const url = new URL(req.url ?? "/", "http://x");
        const estado = url.searchParams.get("status");
        const modulo = url.searchParams.get("module");
        this.json(res, 200, {
          jobs: lista.filter(
            (j) => (!estado || j["status"] === estado) && (!modulo || j["module"] === modulo),
          ),
          next_cursor: null,
        });
        return;
      }
      const job = lista.find((j) => j["id"] === mj[1]);
      if (!job) {
        this.json(res, 404, { error: { code: "not_found", params: {}, message: "nf" } });
        return;
      }
      if (req.method === "GET") {
        this.json(res, 200, job);
        return;
      }
      const cab = req.headers["if-match"];
      if (typeof cab !== "string" || !/^"?\d+"?$/.test(cab)) {
        this.json(res, 400, { error: { code: "if_match_required", params: {}, message: "x" } });
        return;
      }
      if (Number(cab.replace(/"/g, "")) !== job["version"]) {
        this.json(res, 412, {
          error: { code: "version_conflict", params: { current: job["version"] }, message: "x" },
        });
        return;
      }
      if (req.method === "PATCH" && job["module"] !== "instagram") {
        this.json(res, 409, { error: { code: "not_editable", params: {}, message: "x" } });
        return;
      }
      if (req.method === "PATCH") Object.assign(job, vista.cuerpo, { actor: undefined });
      if (mj[2] === "approve") job["status"] = "pending";
      if (mj[2] === "reject") {
        job["status"] = "rejected";
        job["reason"] = `Rechazada «${(vista.cuerpo as { reason?: string }).reason}»`;
        if (job["module"] === "email")
          Object.assign(job, { to: null, subject: null, text: null, content_erased: true });
      }
      job["version"] = (job["version"] as number) + 1;
      this.json(res, 200, job);
      return;
    }
    if (ruta === "/modules" && req.method === "GET") {
      this.json(res, 200, {
        modules: [
          {
            id: "notify",
            name: vista.idioma === "en" ? "Mobile notifications" : "Avisos al móvil",
            description: "d",
            enabled: false,
            fields: [
              {
                name: "telegram_token",
                type: "string",
                secret: true,
                required: false,
                max: 200,
                label: "Token",
                allowed_host: null,
              },
            ],
            tools: [{ name: "notify_me", description: "Avisa" }],
          },
        ],
      });
      return;
    }
    if (ruta === "/profile/modules" && req.method === "GET") {
      const lista = this.modulos.get(vista.perfil ?? "") ?? [];
      this.json(res, 200, {
        modules: lista.map((x) => ({
          id: x.id,
          config: x.config,
          secrets: Object.fromEntries(x.secretos.map((k) => [k, { stored: true }])),
        })),
      });
      return;
    }
    // Ayuda de configuración «detectar mi chat»: el token «sinmensajes» no tiene chats; «invalido», no lo reconoce Telegram.
    if (ruta === "/profile/modules/notify/actions/detect_telegram_chat" && req.method === "POST") {
      const campos =
        (vista.cuerpo as { fields?: Record<string, unknown> } | undefined)?.fields ?? {};
      const token = campos["telegram_token"];
      const falla = (field: string, problem: string) =>
        this.json(res, 422, {
          error: { code: "validation_error", params: { field, problem }, message: "x" },
        });
      if (typeof token !== "string" || token === "")
        return void falla("telegram_token", "required");
      if (token === "invalido") return void falla("telegram_token", "telegram_auth");
      if (token === "sinmensajes") return void falla("chat_id", "no_messages");
      this.json(res, 200, { result: { chat_id: "123456789", name: "Javier" } });
      return;
    }
    const mm = /^\/profile\/modules\/([^/]+)$/.exec(ruta);
    if (mm && req.method === "PUT") {
      const campos =
        (vista.cuerpo as { fields?: Record<string, unknown> } | undefined)?.fields ?? {};
      if (campos["telegram_token"] === "invalido") {
        this.json(res, 422, {
          error: {
            code: "validation_error",
            params: { field: "telegram_token", problem: "invalid_format" },
            message: "x",
          },
        });
        return;
      }
      const guardado = { id: mm[1] ?? "", config: {}, secretos: Object.keys(campos) };
      this.modulos.set(vista.perfil ?? "", [guardado]);
      this.json(res, 200, {
        id: guardado.id,
        config: {},
        secrets: Object.fromEntries(guardado.secretos.map((k) => [k, { stored: true }])),
      });
      return;
    }
    if (mm && req.method === "DELETE") {
      res.writeHead(204);
      res.end();
      return;
    }
    this.json(res, 404, { error: { code: "not_found", params: {}, message: "nf" } });
  }
}
