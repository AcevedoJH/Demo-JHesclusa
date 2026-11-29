/**
 * Lectura de los argumentos de la línea de comandos de los scripts de administración:
 *   sembrar titular --correo a@b.es --nombre "Javier" [--clave-file /ruta]
 * Cada opción lleva su valor (`--opcion valor` o `--opcion=valor`); las que no llevan valor son
 * interruptores (`--sin-comprobar`).
 */
export interface Argumentos {
  comando: string | undefined;
  opciones: Record<string, string | true>;
}

export function leerArgumentos(argv: string[]): Argumentos {
  const [comando, ...resto] = argv;
  const opciones: Record<string, string | true> = {};
  for (let i = 0; i < resto.length; i++) {
    const a = resto[i];
    if (!a.startsWith("--")) throw new Error(`Argumento inesperado: ${a}`);
    const igual = a.indexOf("=");
    if (igual !== -1) {
      opciones[a.slice(2, igual)] = a.slice(igual + 1);
    } else {
      const siguiente = resto[i + 1];
      if (siguiente !== undefined && !siguiente.startsWith("--")) {
        opciones[a.slice(2)] = siguiente;
        i += 1;
      } else {
        opciones[a.slice(2)] = true;
      }
    }
  }
  return { comando: comando?.startsWith("--") ? undefined : comando, opciones };
}

/** Valor de texto de una opción (o `undefined` si no se dio o era un interruptor). */
export function texto(a: Argumentos, nombre: string): string | undefined {
  const v = a.opciones[nombre];
  return typeof v === "string" ? v : undefined;
}

/** Valor obligatorio: si falta, el error dice qué opción hay que dar. */
export function exigir(a: Argumentos, nombre: string): string {
  const v = texto(a, nombre);
  if (!v) throw new Error(`Falta la opción --${nombre}`);
  return v;
}
