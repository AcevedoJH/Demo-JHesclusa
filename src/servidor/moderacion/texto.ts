/**
 * Texto libre seguro para lo que escriben el titular y las personas en la moderación (explicación, nota interna,
 * declaración). Se rechazan, con `422` y no con un error del servidor:
 *  - caracteres de CONTROL (incluido el byte nulo `\u0000`, que PostgreSQL no admite en un `text` y daba un 500);
 *  - caracteres de CAMBIO DE DIRECCIÓN (U+202A–202E, U+2066–2069), que pintan el texto al revés y sirven para
 *    disfrazar contenido.
 * Los saltos de línea y los tabuladores sí valen: es texto libre de varias líneas.
 */
import { z } from "zod";

const PROHIBIDOS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f‪-‮⁦-⁩]/;

/** `true` si el texto no lleva ningún carácter prohibido. */
export const textoLimpio = (t: string): boolean => !PROHIBIDOS.test(t);

/** Cadena de Zod que además rechaza esos caracteres (código `invalid_characters`). */
export const cadenaLimpia = (base: z.ZodString) =>
  base.refine(textoLimpio, {
    message: "invalid_characters",
    params: { code: "invalid_characters" },
  });
