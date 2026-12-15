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

/**
 * ¿Se ofrece «registrarse con Google, Microsoft o GitHub»? Decisión de Javier (2026-12-16): durante la beta cerrada
 * el registro es solo por invitación con contraseña, así que los proveedores se usan únicamente para ENTRAR y para
 * VINCULAR desde Mi cuenta. Con `false` el registro muestra una línea informativa en vez de los botones. La
 * infraestructura (intención `register`, cookie `jah-social-id`, banner de identidad) queda dormida. Pasar a `true`
 * al abrir el servicio al público, junto al modo «crear cuenta sin contraseña» (doc 23).
 */
export const REGISTRO_CON_PROVEEDOR = false;
