/**
 * Reading of the command-line arguments of the administration scripts:
 *   sembrar titular --correo a@b.es --nombre "Javier" [--clave-file /path]
 * Each option carries its value (`--option value` or `--option=value`); those without a value are
 * switches (`--sin-comprobar`).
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

/** Text value of an option (or `undefined` if it was not given or it was a switch). */
export function texto(a: Argumentos, nombre: string): string | undefined {
  const v = a.opciones[nombre];
  return typeof v === "string" ? v : undefined;
}

/** Mandatory value: if it is missing, the error says which option must be given. */
export function exigir(a: Argumentos, nombre: string): string {
  const v = texto(a, nombre);
  if (!v) throw new Error(`Falta la opción --${nombre}`);
  return v;
}
