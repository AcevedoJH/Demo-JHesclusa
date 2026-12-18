// Pruebas de quién ve y usa qué en la administración (doc 20 §3.10).
import { describe, expect, it } from "vitest";
import { menuAdminPara, rutaPermitida } from "@/componentes/estructura/navegacion";
import type { Usuario } from "@/datos/tipos";
import { cumple, veAdministracion } from "@/lib/permisos";

const base = { correo: "a@ejemplo.com", nombre: "A" };
const titular: Usuario = {
  ...base,
  rol: "owner",
  permisos: ["invitations_manage", "moderation_manage"],
};
const normal: Usuario = { ...base, rol: "user", permisos: [] };
const moderador: Usuario = { ...base, rol: "admin", permisos: ["moderation_manage"] };
const invitador: Usuario = { ...base, rol: "admin", permisos: ["invitations_manage"] };
/** Caso raro: un usuario normal con permisos «colados» en los datos NO debe ganar acceso. */
const colado: Usuario = {
  ...base,
  rol: "user",
  permisos: ["moderation_manage", "invitations_manage"],
};

const rutasMenu = (u: Usuario) => menuAdminPara(u).map((e) => e.ruta);

describe("permisos de administración", () => {
  it("el titular lo ve y lo puede todo, incluida la pantalla «Usuarios»", () => {
    expect(veAdministracion(titular)).toBe(true);
    expect(rutasMenu(titular)).toEqual([
      "/admin/users",
      "/admin/invitations",
      "/admin/moderation",
      "/admin/reports",
    ]);
    expect(cumple(titular, "owner")).toBe(true);
  });

  it("un administrador delegado solo ve lo que se le concedió y NUNCA «Usuarios»", () => {
    expect(rutasMenu(moderador)).toEqual(["/admin/moderation", "/admin/reports"]);
    expect(rutasMenu(invitador)).toEqual(["/admin/invitations"]);
    expect(cumple(moderador, "owner")).toBe(false);
    expect(cumple(invitador, "owner")).toBe(false);
  });

  it("un usuario normal no ve nada de administración (ni con permisos colados en los datos)", () => {
    for (const u of [normal, colado]) {
      expect(veAdministracion(u)).toBe(false);
      expect(rutasMenu(u)).toEqual([]);
      expect(cumple(u, "moderation_manage")).toBe(false);
      expect(rutaPermitida(u, "/admin/moderation")).toBe(false);
    }
  });

  it("las rutas: cada una exige su permiso; las desconocidas de /admin solo las abre el titular", () => {
    expect(rutaPermitida(moderador, "/admin/moderation")).toBe(true);
    expect(rutaPermitida(moderador, "/admin/invitations")).toBe(false);
    expect(rutaPermitida(moderador, "/admin/users")).toBe(false);
    expect(rutaPermitida(invitador, "/admin/invitations")).toBe(true);
    expect(rutaPermitida(invitador, "/admin/moderation")).toBe(false);
    expect(rutaPermitida(moderador, "/admin/otra-cosa")).toBe(false);
    expect(rutaPermitida(titular, "/admin/otra-cosa")).toBe(true);
    // Fuera de /admin cualquiera con sesión puede entrar.
    expect(rutaPermitida(normal, "/inbox")).toBe(true);
  });
});
