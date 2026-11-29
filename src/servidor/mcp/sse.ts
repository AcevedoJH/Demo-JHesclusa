/**
 * Lector mínimo de «Server-Sent Events» (SSE): convierte el texto que llega por trozos en eventos.
 * Formato: líneas `event: nombre` y `data: …`, y una línea en blanco cierra cada evento. Las líneas que
 * empiezan por `:` son comentarios (latidos) y se ignoran.
 */
export interface EventoSse {
  nombre: string;
  datos: string;
}

export class AnalizadorSse {
  private resto = "";
  private nombre = "message";
  private datos: string[] = [];

  /** Añade el texto recibido y devuelve los eventos que ya están completos. */
  empujar(texto: string): EventoSse[] {
    this.resto += texto;
    const salida: EventoSse[] = [];
    let i: number;
    while ((i = this.resto.search(/\r?\n/)) !== -1) {
      const linea = this.resto.slice(0, i);
      this.resto = this.resto.slice(i + (this.resto[i] === "\r" ? 2 : 1));
      if (linea === "") {
        // Línea en blanco: fin del evento.
        if (this.datos.length > 0)
          salida.push({ nombre: this.nombre, datos: this.datos.join("\n") });
        this.nombre = "message";
        this.datos = [];
      } else if (linea.startsWith(":")) {
        /* comentario / latido */
      } else {
        const dos = linea.indexOf(":");
        const campo = dos === -1 ? linea : linea.slice(0, dos);
        const valor = dos === -1 ? "" : linea.slice(dos + 1).replace(/^ /, "");
        if (campo === "event") this.nombre = valor;
        else if (campo === "data") this.datos.push(valor);
      }
    }
    return salida;
  }
}
