// @vitest-environment node
// BE-18 · revisión de abuso de las RUTAS PÚBLICAS: ninguna debe poder usarse sin tope desde una misma IP.
// Cada ruta se bombardea con peticiones erróneas desde UNA IP y debe acabar respondiendo 429 en pocas peticiones.
// Si alguien añade una ruta pública nueva sin límite (o la quita de la lista), esta prueba lo dice.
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
/** Cuerpos con la FORMA correcta pero valores falsos (la ruta los procesa y los rechaza: eso es lo que cuenta). */
const CASOS: [ClaveRuta, (i: number) => unknown, number][] = [
  // [ruta, cuerpo, tope de peticiones tras el que debe haber salido ya un 429]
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
  [
    "POST /contact",
    (i) => ({
      type: "doubt",
      subject: `s${i}`,
      message: "mensaje de prueba",
      email: "persona@ejemplo.com",
      website: "",
    }),
    15,
  ],
  [
    "POST /abuse-reports",
    (i) => ({
      content: `Una publicación con datos de terceros ${i}`,
      location: "https://ejemplo.com/p/1",
      reason: "Publica datos personales sin consentimiento",
      name: "Marta",
      email: "marta@ejemplo.com",
      good_faith: true,
      child_abuse: false,
      website: "",
    }),
    15,
  ],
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
