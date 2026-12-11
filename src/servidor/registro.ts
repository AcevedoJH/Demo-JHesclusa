/**
 * REGISTRO (logs) del servidor: el ÚNICO sitio desde el que el código escribe en la salida estándar.
 *
 * Por qué existe: lo que se escribe en los logs acaba en `docker compose logs`, en copias y, a veces, pegado en un
 * chat para pedir ayuda. Un log NO es un sitio seguro para datos personales ni secretos. Aquí se garantiza, por
 * construcción, que aunque alguien añada por descuido `error: e.message` (que puede traer una cadena de conexión,
 * un token en una URL o un correo), eso sale ENMASCARADO. Es una red de seguridad: la regla sigue siendo no meter
 * datos sensibles en el log (solo metadatos: el tipo de fallo, un código, un estado HTTP).
 *
 * Qué se enmascara (en CUALQUIER texto del registro):
 *   - credenciales dentro de una URL (`postgres://usuario:clave@host` → `postgres://[oculto]@host`);
 *   - JWT, cabeceras `Bearer …` y `Basic …`;
 *   - correos electrónicos;
 *   - direcciones IP (v4 y v6);
 *   - cadenas largas que parecen secretos (≥ 24 caracteres con letras Y números: hex, base64, tokens);
 *   - el VALOR de cualquier campo cuya clave suene a secreto (`password`, `token`, `secret`, `clave`, `cookie`…).
 * Los textos se acortan a 300 caracteres. Los UUID (p. ej. `request_id`) se respetan: no son secretos y sirven para
 * seguir una petición.
 */

const MAX_TEXTO = 300;
const OCULTO = "[oculto]";

/** Claves cuyo valor jamás debe salir, sea lo que sea. */
const CLAVE_SENSIBLE =
  /pass(word)?|clave|secret|token|authorization|cookie|api[-_]?key|credential|signature|firma|email|correo|\bip\b/i;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Enmascara lo sensible de un texto libre. Siempre devuelve un texto de como mucho `MAX_TEXTO` caracteres. */
export function redactar(texto: string): string {
  let t = texto
    // credenciales en URL: esquema://usuario:clave@
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, `$1${OCULTO}@`)
    // JWT (tres bloques base64url separados por puntos, empiezan por eyJ)
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, OCULTO)
    // Authorization: Bearer xxx / Basic xxx
    .replace(/\b(bearer|basic)\s+[\w.~+/=-]+/gi, `$1 ${OCULTO}`)
    // correos
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, OCULTO)
    // IPv4
    .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, OCULTO)
    // IPv6: forma completa (8 grupos) o abreviada con «::». No confunde horas como 12:04:27.
    .replace(/(?<![\w:])(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}(?![\w:])/gi, OCULTO)
    .replace(/(?<![\w:])[0-9a-f:]*[0-9a-f]?::[0-9a-f:]*(?![\w:])/gi, OCULTO);
  // Cadenas largas con letras y números (hex, base64, tokens). Los UUID y el texto snake_case sin números se respetan.
  t = t.replace(/[A-Za-z0-9+/_=-]{24,}/g, (m) =>
    UUID.test(m) || !/\d/.test(m) || !/[A-Za-z]/.test(m) ? m : OCULTO,
  );
  return t.length > MAX_TEXTO ? `${t.slice(0, MAX_TEXTO)}…` : t;
}

/** Aplica `redactar` a todos los textos de un valor (recursivo) y oculta los campos de clave sensible. */
export function limpiar(valor: unknown, clave = "", profundidad = 0): unknown {
  if (CLAVE_SENSIBLE.test(clave)) return OCULTO;
  if (typeof valor === "string") return redactar(valor);
  if (valor === null || typeof valor === "number" || typeof valor === "boolean") return valor;
  if (profundidad > 4) return OCULTO;
  if (Array.isArray(valor))
    return valor.slice(0, 20).map((v) => limpiar(v, clave, profundidad + 1));
  if (typeof valor === "object") {
    const salida: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      salida[k] = limpiar(v, k, profundidad + 1);
    }
    return salida;
  }
  return OCULTO; // funciones, símbolos, bigint…
}

/** Una línea JSON con los campos ya limpios. */
function linea(campos: Record<string, unknown>): string {
  return JSON.stringify(limpiar(campos));
}

/** Registra un error. Usar SIEMPRE esto, nunca `console.error` a pelo (lo vigila una prueba). */
export function registrarError(campos: Record<string, unknown>): void {
  console.error(linea({ nivel: "error", ...campos }));
}

/** Registra un aviso (algo raro que no es un error). */
export function registrarAviso(campos: Record<string, unknown>): void {
  console.warn(linea({ nivel: "aviso", ...campos }));
}
