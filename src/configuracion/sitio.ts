/**
 * Public address of the panel. It is used to show the gateway URL that Claude Code must be configured with.
 * When reusing the project as a template, it is changed here.
 */
export const URL_PUBLICA = "https://jhesclusa.acevedojavier.dev";

/**
 * Is the gateway (`/mcp/…`) behind Cloudflare Access with a SERVICE TOKEN? (the owner's testing phase:
 * Access covered the whole subdomain). It is now `false`: Access stays only on administration and
 * `/mcp` is protected only by the gateway token. With `true`, the "Connect Claude Code" command adds the two
 * Cloudflare headers. Switch to `false` when Access stays only on administration and the gateway is protected
 * only by each person's gateway token.
 */
export const GATEWAY_DETRAS_DE_ACCESS = false;

/**
 * Is "sign up with Google, Microsoft or GitHub" offered? The owner's decision: during the closed beta
 * sign-up is by invitation with a password only, so providers are used only to SIGN IN and to
 * LINK from My account. With `false` sign-up shows an informative line instead of the buttons. The
 * infrastructure (`register` intent, `jah-social-id` cookie, identity banner) stays dormant. Switch to `true`
 * when opening the service to the public, together with the "create account without password" mode.
 */
export const REGISTRO_CON_PROVEEDOR = false;
