/**
 * The approval QUEUE of a MULTIPURPOSE server seen with the same shape as that of a classic queue server
 * (`ClienteCola`): so the inbox handlers (`manejadoresCola.ts`) serve both without duplication.
 *
 * What the multipurpose MCP does NOT have yet (undo approval, reopen, retry, trash, live events) is
 * answered `501 not_implemented`: the interface does not offer it for these servers until it exists.
 */
import { ErrorHttp } from "../http/errores";
import type { ClienteMultiuso, Idioma } from "./clienteMultiuso";
import { trabajoAPanel } from "./trabajosMultiuso";

export type TrabajoCola = { id: string; version: number } & Record<string, unknown>;

/** What the inbox needs from a server, whatever its kind. */
export interface ColaServidor {
  listar(f: {
    estado?: string;
    limite?: number;
    cursor?: string;
    papelera?: boolean;
  }): Promise<{ jobs: TrabajoCola[]; next_cursor: string | null }>;
  obtener(id: string): Promise<TrabajoCola>;
  editar(
    id: string,
    version: number,
    actor: string,
    cambios: { caption?: string; alt_text?: string; publish_at?: string },
  ): Promise<TrabajoCola>;
  aprobar(id: string, version: number, actor: string, publicarYa: boolean): Promise<TrabajoCola>;
  rechazar(id: string, version: number, actor: string, motivo: string): Promise<TrabajoCola>;
  transicion(
    id: string,
    accion: "unapprove" | "reopen" | "retry" | "trash" | "restore",
    version: number,
    actor: string,
  ): Promise<TrabajoCola>;
  eliminar(id: string, version: number, actor: string): Promise<void>;
  vaciarPapelera(actor: string): Promise<number>;
}

const noDisponible = () => new ErrorHttp(501, "not_implemented");

export class ColaMultiuso implements ColaServidor {
  constructor(
    private readonly cliente: ClienteMultiuso,
    private readonly perfil: string,
    private readonly idioma: Idioma,
  ) {}

  async listar(f: { estado?: string; limite?: number; cursor?: string; papelera?: boolean }) {
    // There is no trash in the multipurpose MCP yet: its view is always empty.
    if (f.papelera) return { jobs: [], next_cursor: null };
    const r = await this.cliente.trabajos(
      this.perfil,
      { estado: f.estado, limite: f.limite },
      this.idioma,
    );
    return { jobs: r.jobs.map((j) => trabajoAPanel(j) as TrabajoCola), next_cursor: r.next_cursor };
  }

  async obtener(id: string) {
    return trabajoAPanel(await this.cliente.trabajo(this.perfil, id, this.idioma)) as TrabajoCola;
  }

  async editar(
    id: string,
    version: number,
    actor: string,
    cambios: { caption?: string; alt_text?: string; publish_at?: string },
  ) {
    return trabajoAPanel(
      await this.cliente.editarTrabajo(this.perfil, id, version, actor, cambios, this.idioma),
    ) as TrabajoCola;
  }

  async aprobar(id: string, version: number, actor: string, publicarYa: boolean) {
    // "Approve and publish now" does not exist here: it is published at its time (or as soon as its turn comes if it already passed).
    if (publicarYa) throw noDisponible();
    return trabajoAPanel(
      await this.cliente.aprobarTrabajo(this.perfil, id, version, actor, this.idioma),
    ) as TrabajoCola;
  }

  async rechazar(id: string, version: number, actor: string, motivo: string) {
    return trabajoAPanel(
      await this.cliente.rechazarTrabajo(this.perfil, id, version, actor, motivo, this.idioma),
    ) as TrabajoCola;
  }

  /**
   * Inbox counters. The multipurpose MCP has no `/stats`: the proposals of each state are counted
   * (up to 100 per state; with more, the figure stays at 100). No trash and no "next publication".
   */
  async resumen() {
    const estados = [
      "pending_approval",
      "pending",
      "processing",
      "published",
      "rejected",
      "failed",
    ];
    const cuentas = await Promise.all(
      estados.map(async (estado) => {
        const r = await this.cliente.trabajos(this.perfil, { estado, limite: 100 }, this.idioma);
        return [estado, r.jobs.length] as const;
      }),
    );
    return Object.fromEntries(cuentas) as Record<string, number>;
  }

  async transicion(): Promise<TrabajoCola> {
    throw noDisponible();
  }
  async eliminar(): Promise<void> {
    throw noDisponible();
  }
  async vaciarPapelera(): Promise<number> {
    throw noDisponible();
  }
}
