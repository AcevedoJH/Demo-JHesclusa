// Help tests: search, articles according to permissions and support link.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Ayuda } from "@/componentes/ayuda/Ayuda";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ARTICULOS_AYUDA } from "@/contenido/ayuda";
import { ProveedorDatos } from "@/datos/fuente";
import { ProveedorSesion } from "@/datos/sesion";
import { crearFuenteDatosMock } from "@/datos/mock";
import type { Usuario } from "@/datos/tipos";
import { articulosVisibles, buscarAyuda, normalizar } from "@/lib/ayuda";

const personas: Record<string, Usuario> = {
  normal: { correo: "u@ejemplo.com", nombre: "Usuario", rol: "user", permisos: [] },
  invitador: {
    correo: "i@ejemplo.com",
    nombre: "Invitador",
    rol: "admin",
    permisos: ["invitations_manage"],
  },
  titular: {
    correo: "t@ejemplo.com",
    nombre: "Titular",
    rol: "owner",
    permisos: ["invitations_manage", "moderation_manage"],
  },
};

function renderizar(persona: keyof typeof personas = "normal") {
  sessionStorage.setItem("jah-sesion-demo", JSON.stringify(personas[persona]));
  return render(
    <Proveedores>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <ProveedorSesion>
          <Ayuda />
        </ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

// The title is the first text of each topic's button (the second is its summary).
const titulos = () =>
  screen
    .getAllByRole("heading", { level: 2 })
    .map((h) => h.querySelector("span")?.textContent ?? "");

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("buscador de la ayuda (lógica)", () => {
  it("normaliza tildes y mayúsculas", () => {
    expect(normalizar("Contraseña ÁLVARO")).toBe("contrasena alvaro");
  });

  it("una palabra clave encuentra el tema aunque no esté en el título", () => {
    const ids = (q: string) => buscarAyuda(ARTICULOS_AYUDA, q, "es").map((a) => a.id);
    expect(ids("claude")[0]).toBe("conectar-claude-code");
    expect(ids("CLAU")).toContain("conectar-claude-code"); // start of a word
    expect(ids("contrasena")).toContain("mi-cuenta"); // without accent
    expect(ids("2fa")).toContain("mi-cuenta");
    expect(ids("revocar")).toContain("tokens-gateway");
  });

  it("todas las palabras deben aparecer; sin consulta salen todos; una rareza no da nada", () => {
    expect(buscarAyuda(ARTICULOS_AYUDA, "claude token", "es").map((a) => a.id)).toContain(
      "conectar-claude-code",
    );
    expect(buscarAyuda(ARTICULOS_AYUDA, "claude xyzqwerty", "es")).toEqual([]);
    expect(buscarAyuda(ARTICULOS_AYUDA, "  ", "es")).toHaveLength(ARTICULOS_AYUDA.length);
  });

  it("el título pesa más que el texto: «token» pone antes los tokens de gateway", () => {
    expect(buscarAyuda(ARTICULOS_AYUDA, "tokens", "es")[0]?.id).toBe("tokens-gateway");
  });

  it("también se busca en inglés", () => {
    expect(buscarAyuda(ARTICULOS_AYUDA, "password", "en").map((a) => a.id)).toContain("mi-cuenta");
  });

  it("los temas de administración solo los ve quien tiene el permiso", () => {
    const ids = (u: Usuario) => articulosVisibles(ARTICULOS_AYUDA, u).map((a) => a.id);
    expect(ids(personas.normal!)).not.toEqual(expect.arrayContaining(["invitar-personas"]));
    for (const id of ["invitar-personas", "moderacion", "usuarios-permisos"]) {
      expect(ids(personas.normal!)).not.toContain(id);
    }
    expect(ids(personas.invitador!)).toContain("invitar-personas");
    expect(ids(personas.invitador!)).not.toContain("moderacion");
    expect(ids(personas.invitador!)).not.toContain("usuarios-permisos");
    expect(ids(personas.titular!)).toEqual(
      expect.arrayContaining(["invitar-personas", "moderacion", "usuarios-permisos"]),
    );
  });
});

describe("pantalla Ayuda", () => {
  it("un usuario normal no ve ni busca los temas de administración", async () => {
    const usuario = userEvent.setup();
    renderizar("normal");
    expect(await screen.findByText(/Mostrando 19 de 19 temas/)).toBeInTheDocument();
    expect(screen.queryByText("Invitar a personas")).not.toBeInTheDocument();
    await usuario.type(screen.getByLabelText("Buscar en la ayuda"), "delegar");
    expect(screen.queryByText("Revisar casos de moderación")).not.toBeInTheDocument();
    expect(await screen.findByText(/No hay ayuda sobre «delegar»/)).toBeInTheDocument();
  });

  it("el titular ve todos los temas, también los de administración", async () => {
    renderizar("titular");
    expect(await screen.findByText(/Mostrando 22 de 22 temas/)).toBeInTheDocument();
    expect(titulos()).toContain("Usuarios y permisos de administración");
  });

  it("escribir una palabra clave exclusiva («anthropic») deja el tema de Claude Code, que sale abierto al ser el único", async () => {
    const usuario = userEvent.setup();
    renderizar("normal");
    await usuario.type(await screen.findByLabelText("Buscar en la ayuda"), "anthropic");
    expect(titulos()).toEqual(["Conectar tu agente (Claude Code y Codex)"]);
    const boton = screen.getByRole("button", { name: /Conectar tu agente/ });
    expect(boton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/nunca te pide ni guarda esas credenciales/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Ir a «Tokens y conexión»" })).toHaveAttribute(
      "href",
      "/settings/tokens",
    );
  });

  it("los temas se abren y cierran con su botón", async () => {
    const usuario = userEvent.setup();
    renderizar("normal");
    const boton = await screen.findByRole("button", { name: /Tokens de gateway/ });
    expect(boton).toHaveAttribute("aria-expanded", "false");
    await usuario.click(boton);
    expect(boton).toHaveAttribute("aria-expanded", "true");
    expect(
      within(document.getElementById(boton.getAttribute("aria-controls")!)!).getByText(/«llave»/),
    ).toBeVisible();
    await usuario.click(boton);
    expect(boton).toHaveAttribute("aria-expanded", "false");
  });

  it("siempre ofrece contactar con soporte", async () => {
    renderizar("normal");
    expect(await screen.findByRole("link", { name: "Contactar con soporte" })).toHaveAttribute(
      "href",
      "/contact",
    );
  });
});
