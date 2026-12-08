/**
 * La COLA de aprobación de un servidor MULTIUSO vista con la misma forma que la de un servidor de cola clásico
 * (`ClienteCola`): así los manejadores de la bandeja (`manejadoresCola.ts`) sirven a los dos sin duplicarse.
 *
 * Lo que el MCP multiuso todavía NO tiene (deshacer aprobación, reabrir, reintentar, papelera, eventos en vivo) se
 * contesta `501 not_implemented`: la interfaz no lo ofrece para estos servidores hasta que exista (6.5c).
 */
import { ErrorHttp } from "../http/errores";
import type { ClienteMultiuso, Idioma } from "./clienteMultiuso";
import { trabajoAPanel } from "./trabajosMultiuso";

export type TrabajoCola = { id: string; version: number } & Record<string, unknown>;

/** Lo que la bandeja necesita de un servidor, sea del tipo que sea. */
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
    // Aún no hay papelera en el MCP multiuso: su vista está siempre vacía.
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
    // «Aprobar y publicar ya» no existe aquí: se publica a su hora (o en cuanto toque si ya pasó).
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
   * Contadores de la bandeja. El MCP multiuso no tiene `/stats`: se cuentan las propuestas de cada estado
   * (hasta 100 por estado; con más, la cifra se queda en 100). Sin papelera ni «próxima publicación».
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
