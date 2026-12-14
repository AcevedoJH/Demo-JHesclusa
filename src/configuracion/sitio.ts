/**
 * Dirección pública del panel (doc 09). Se usa para mostrar la URL del gateway que debe configurar
 * Claude Code. Al reutilizar el proyecto como plantilla, se cambia aquí.
 */
export const URL_PUBLICA = "https://jhesclusa.acevedojavier.dev";

/**
 * ¿El gateway (`/mcp/…`) está detrás de Cloudflare Access con un TOKEN DE SERVICIO? (fase de pruebas del titular:
 * Access cubría todo el subdominio, ADR-025). Desde 2026-12-14 es `false`: Access quedó solo en administración y
 * `/mcp` se protege únicamente con el token de gateway. Con `true`, el comando de «Conectar Claude Code» añade las dos
 * cabeceras de Cloudflare. Pasar a `false` cuando Access quede solo en administración y el gateway se proteja
 * únicamente con el token de gateway de cada persona (doc 32, BE-7).
 */
export const GATEWAY_DETRAS_DE_ACCESS = false;
