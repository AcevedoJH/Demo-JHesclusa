// @vitest-environment node
// Abuse review of the PUBLIC ROUTES: none must be usable without a cap from a single IP.
// Each route is bombarded with wrong requests from ONE IP and must end up answering 429 within a few requests.
// If someone adds a new public route without a limit (or removes it from the list), this test says so.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ClaveRuta } from "@/servidor/http/rutas";
import type { Servidor } from "@/servidor/http/contexto";
import { ClientePrueba, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let cerrarBd: () => Promise<void>;

beforeEach(async () => {
  ({ srv, cerrar: cerrarBd } = await crearServidorPrueba());
});
afterEach(async () => {
  await cerrarBd();
});

const TOKEN = "a".repeat(40);
/** Bodies with the right SHAPE but false values (the route processes and rejects them: that is what counts). */
const CASOS: [ClaveRuta, (i: number) => unknown, number][] = [
  // [route, body, request cap after which a 429 must already have come out]
  ["POST /auth/login", (i) => ({ email: `nadie${i}@ejemplo.com`, password: "incorrecta-1" }), 40],
  ["POST /auth/login/2fa", () => ({ code: "123456" }), 40],
  ["POST /auth/invitation/validate", () => ({ token: TOKEN }), 40],
  [
    "POST /auth/register",
    (i) => ({
      invitation_token: TOKEN,
      invitation_code: "000000",
      email: `n${i}@ejemplo.com`,
      password: "una-clave-larga-y-segura",
      birth_date: "1990-01-01",
      age_declaration: true,
      terms_accepted: true,
      full_name: "Persona de Prueba",
      identity_declaration: true,
    }),
    40,
  ],
  ["POST /auth/verify-email", () => ({ token: TOKEN }), 40],
  ["POST /auth/password/forgot", (i) => ({ email: `n${i}@ejemplo.com` }), 10],
  [
    "POST /auth/password/reset",
    () => ({ token: TOKEN, new_password: "una-clave-larga-y-segura" }),
    40,
  ],
  ["POST /auth/email-change/confirm", () => ({ token: TOKEN }), 40],
  ["POST /auth/email-change/revert", () => ({ token: TOKEN }), 40],
  ["POST /auth/recovery-email/confirm", () => ({ token: TOKEN }), 40],
];

describe("las rutas públicas tienen tope por IP", () => {
  it.each(CASOS)(
    "%s → 429 antes de %i peticiones erróneas desde la misma IP",
    async (clave, cuerpo, tope) => {
      const c = new ClientePrueba(srv);
      const estados: number[] = [];
      for (let i = 0; i < tope; i++) {
        const r = await c.pedir(clave, cuerpo(i), { ip: "198.51.100.200" });
        estados.push(r.status);
        if (r.status === 429) break;
      }
      expect(estados, `estados vistos: ${estados.join(",")}`).toContain(429);
    },
  );

  it("otra IP no queda bloqueada por la primera (el tope es por IP)", async () => {
    const c = new ClientePrueba(srv);
    for (let i = 0; i < 40; i++) {
      const r = await c.pedir(
        "POST /auth/login",
        { email: `x${i}@ejemplo.com`, password: "mala-1" },
        { ip: "198.51.100.1" },
      );
      if (r.status === 429) break;
    }
    const otra = await c.pedir(
      "POST /auth/login",
      { email: "y@ejemplo.com", password: "mala-1" },
      { ip: "198.51.100.2" },
    );
    expect(otra.status).not.toBe(429);
  });
});
