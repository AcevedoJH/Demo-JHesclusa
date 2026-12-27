/**
 * Demo mode: shows helpers to try the application with sample data
 * (test links, test codes, notice preview).
 * It is enabled only in development or if NEXT_PUBLIC_MODO_DEMO=1 is defined at build time.
 * In real production it is DISABLED.
 */
export const MODO_DEMO =
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_MODO_DEMO === "1";

/**
 * THE SWITCH of the public (hosted) demo: `NEXT_PUBLIC_DEMO_PUBLICA=1` at build time (`npm run build:publica`).
 * It is a separate variable from `MODO_DEMO` on purpose: the browser tests use the sample data WITH the
 * administration, and they must keep testing it.
 *
 * With it on: the root goes straight to sign-in (already filled in), whoever enters is always a regular user and the
 * administration screens are not included in the build (see `next.config.mjs`).
 */
export const DEMO_PUBLICA = process.env.NEXT_PUBLIC_DEMO_PUBLICA === "1";

/** The sample credentials shown already filled in. They are not secret: any email and password would work. */
export const CUENTA_DEMO_PUBLICA = { correo: "demo@ejemplo.com", clave: "demo-password-2026" };
