/**
 * Minimal "Server-Sent Events" (SSE) reader: converts the text arriving in chunks into events.
 * Format: `event: name` and `data: …` lines, and a blank line closes each event. Lines that
 * start with `:` are comments (heartbeats) and are ignored.
 */
export interface EventoSse {
  nombre: string;
  datos: string;
}

export class AnalizadorSse {
  private resto = "";
  private nombre = "message";
  private datos: string[] = [];

  /** Appends the received text and returns the events that are already complete. */
  empujar(texto: string): EventoSse[] {
    this.resto += texto;
    const salida: EventoSse[] = [];
    let i: number;
    while ((i = this.resto.search(/\r?\n/)) !== -1) {
      const linea = this.resto.slice(0, i);
      this.resto = this.resto.slice(i + (this.resto[i] === "\r" ? 2 : 1));
      if (linea === "") {
        // Blank line: end of the event.
        if (this.datos.length > 0)
          salida.push({ nombre: this.nombre, datos: this.datos.join("\n") });
        this.nombre = "message";
        this.datos = [];
      } else if (linea.startsWith(":")) {
        /* comment / heartbeat */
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
