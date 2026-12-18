/**
 * Demo seeding: creates the expected accounts once, is idempotent, and the privileged accounts can really log in
 * with a TOTP code computed from the seed written to `totp.json` (what `/dev/correos` shows).
 */
import { eq } from "drizzle-orm";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { concesionesVigentes } from "@/servidor/admin/permisos";
import { adminGrants, denuncias, user } from "@/servidor/bd/esquema";
import { CLAVE_DEMO, CUENTAS_DEMO, sembrarDemo } from "@/servidor/demo/sembrado";
import { codigoTotp } from "@/servidor/demo/totp";
import { crearAuth } from "@/servidor/auth/auth";
import { crearBdPrueba } from "../servidor/bdPrueba";

const SECRETO = "s".repeat(40);
const URL_BASE = "http://localhost:3000";

describe("demo seeding", () => {
  let ctx: Awaited<ReturnType<typeof crearBdPrueba>>;
  let carpeta: string;

  beforeAll(async () => {
    ctx = await crearBdPrueba();
    carpeta = await mkdtemp(join(tmpdir(), "demo-"));
  }, 60_000);
  afterAll(async () => {
    await ctx.cerrar();
    await rm(carpeta, { recursive: true, force: true });
  });

  it("creates owner, admins, users and reports; running it twice does nothing", async () => {
    const opciones = { secretoAuth: SECRETO, urlBase: URL_BASE, carpetaDatos: carpeta };
    expect((await sembrarDemo(ctx.bd, opciones)).sembrado).toBe(true);
    expect((await sembrarDemo(ctx.bd, opciones)).sembrado).toBe(false);

    const filas = await ctx.bd.select().from(user);
    expect(filas).toHaveLength(6);
    expect(filas.filter((f) => f.rol === "owner")).toHaveLength(1);
    expect(filas.filter((f) => f.rol === "admin")).toHaveLength(2);
    expect(filas.filter((f) => f.twoFactorEnabled)).toHaveLength(3);
    expect(await ctx.bd.select().from(denuncias)).toHaveLength(2);

    const [adminU] = filas.filter((f) => f.email === CUENTAS_DEMO.adminUsuarios.correo);
    const permisos = (await concesionesVigentes(ctx.bd, adminU!.id)).flatMap((c) => c.permisos);
    expect(permisos).toContain("users_manage");
    expect(permisos).toContain("users_view"); // «manage» implies the lower level
    expect(await ctx.bd.select().from(adminGrants)).toHaveLength(2);
  }, 120_000);

  it("the owner logs in with a TOTP code computed from the stored seed", async () => {
    const semillas = JSON.parse(await readFile(join(carpeta, "totp.json"), "utf8")) as Record<
      string,
      string
    >;
    const semilla = semillas[CUENTAS_DEMO.titular.correo]!;
    const auth = crearAuth({ bd: ctx.bd, secreto: SECRETO, urlBase: URL_BASE });
    const paso1 = await auth.api.signInEmail({
      body: { email: CUENTAS_DEMO.titular.correo, password: CLAVE_DEMO },
      returnHeaders: true,
    });
    expect((paso1.response as { twoFactorRedirect?: boolean }).twoFactorRedirect).toBe(true);
    const cookie = paso1.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const codigo = codigoTotp(semilla);
    const paso2 = await auth.api.verifyTOTP({
      body: { code: codigo },
      headers: new Headers({ cookie }),
    });
    expect(paso2.user.email).toBe(CUENTAS_DEMO.titular.correo);
    // sanity: nothing else changed
    expect((await ctx.bd.select().from(user).where(eq(user.rol, "owner")))[0]?.emailVerified).toBe(
      true,
    );
  }, 120_000);
});
