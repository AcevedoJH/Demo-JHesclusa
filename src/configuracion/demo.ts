/**
 * Demo mode: shows helpers to try the application with sample data
 * (test links, test codes, notice preview).
 * It is enabled only in development or if NEXT_PUBLIC_MODO_DEMO=1 is defined at build time.
 * In real production it is DISABLED.
 */
export const MODO_DEMO =
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_MODO_DEMO === "1";
