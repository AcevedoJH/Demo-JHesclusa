/**
 * Safe free text for what the owner and people write in moderation (explanation, internal note,
 * statement). These are rejected, with `422` and not with a server error:
 *  - CONTROL characters (including the null byte `\u0000`, which PostgreSQL does not accept in a `text` and used to give a 500);
 *  - DIRECTION-CHANGE characters (U+202A–202E, U+2066–2069), which paint the text backwards and are used to
 *    disguise content.
 * Line breaks and tabs are fine: it is free multi-line text.
 */
import { z } from "zod";

const PROHIBIDOS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f‪-‮⁦-⁩]/;

/** `true` if the text carries no forbidden character. */
export const textoLimpio = (t: string): boolean => !PROHIBIDOS.test(t);

/** Zod string that also rejects those characters (code `invalid_characters`). */
export const cadenaLimpia = (base: z.ZodString) =>
  base.refine(textoLimpio, {
    message: "invalid_characters",
    params: { code: "invalid_characters" },
  });
