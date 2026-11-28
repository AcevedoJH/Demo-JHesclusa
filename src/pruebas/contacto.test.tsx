// Pruebas de la página pública de contacto con soporte.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaginaContacto } from "@/componentes/estructura/PaginaContacto";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

function renderizar() {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <PaginaContacto />
      </ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => localStorage.clear());

describe("Contacto", () => {
  it("ofrece los tres tipos de mensaje, enlaza a la ayuda y avisa de no escribir secretos", () => {
    renderizar();
    expect(
      screen.getByRole("heading", { level: 1, name: "Contactar con soporte" }),
    ).toBeInTheDocument();
    const tipo = screen.getByLabelText("¿Qué quieres decirnos?");
    expect(Array.from(tipo.querySelectorAll("option")).map((o) => o.textContent)).toEqual([
      "Tengo una duda",
      "Algo no funciona",
      "Una sugerencia",
    ]);
    expect(screen.getByRole("link", { name: "Ir a la ayuda" })).toHaveAttribute("href", "/help");
    expect(screen.getByText(/no escribas aquí contraseñas ni tokens/)).toBeInTheDocument();
  });

  it("a la izquierda lleva las preguntas frecuentes, que se abren y se cierran", async () => {
    const usuario = userEvent.setup();
    renderizar();
    expect(
      screen.getByRole("heading", { level: 2, name: "Preguntas frecuentes" }),
    ).toBeInTheDocument();
    const pregunta = screen.getByRole("button", {
      name: "¿Se publica algo sin que yo lo apruebe?",
    });
    expect(pregunta).toHaveAttribute("aria-expanded", "false");
    await usuario.click(pregunta);
    expect(pregunta).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/Todo lo que propone tu agente queda pendiente/)).toBeVisible();
    await usuario.click(pregunta);
    expect(pregunta).toHaveAttribute("aria-expanded", "false");
  });

  it("la casilla «he leído y acepto» nunca viene marcada y sus enlaces abren la política de privacidad y los términos en otra pestaña", () => {
    renderizar();
    const casilla = screen.getByRole("checkbox", {
      name: /He leído y acepto la Política de privacidad y los Términos de uso/,
    });
    expect(casilla).not.toBeChecked();
    // Solo los enlaces de la propia casilla (el pie de página tiene otros iguales).
    const dentro = within(casilla.closest(".check") as HTMLElement);
    const privacidad = dentro.getByRole("link", { name: "Política de privacidad" });
    expect(privacidad).toHaveAttribute("href", "/legal/privacidad");
    expect(privacidad).toHaveAttribute("target", "_blank");
    expect(privacidad).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(dentro.getByRole("link", { name: "Términos de uso" })).toHaveAttribute(
      "href",
      "/legal/terminos",
    );
  });

  it("indica que el sitio usa reCAPTCHA, SIN enlaces a la política ni a las condiciones de Google (Google ya no lo pide desde el 2-abr-2026)", () => {
    renderizar();
    const aviso = screen.getByTestId("aviso-recaptcha");
    expect(aviso).toHaveTextContent("Este sitio está protegido por reCAPTCHA.");
    expect(within(aviso).queryAllByRole("link")).toHaveLength(0);
    // Ningún enlace de la página va a Google: solo a NUESTRAS políticas y a la ayuda.
    const externos = screen
      .queryAllByRole("link")
      .filter((a) => /google\.com/.test(a.getAttribute("href") ?? ""));
    expect(externos).toHaveLength(0);
  });

  it("sin aceptar la política y los términos no se envía", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.type(screen.getByLabelText("Asunto"), "Una duda");
    await usuario.type(screen.getByLabelText("Mensaje"), "Hola");
    await usuario.type(screen.getByLabelText("Tu correo"), "yo@ejemplo.com");
    await usuario.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("marcar que has leído y aceptas");
    expect(screen.queryByTestId("referencia-contacto")).not.toBeInTheDocument();
  });

  it("lleva un botón para volver a JAHesclusa (al acceso si no hay sesión)", () => {
    renderizar();
    expect(screen.getByRole("link", { name: /Volver a JAHesclusa/ })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("sin asunto, mensaje o correo válido avisa y no envía", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Indica el asunto, tu mensaje y un correo válido",
    );
    expect(screen.queryByTestId("referencia-contacto")).not.toBeInTheDocument();
  });

  it("enviado: acuse con referencia y se puede enviar otro", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.selectOptions(screen.getByLabelText("¿Qué quieres decirnos?"), "problem");
    await usuario.type(screen.getByLabelText("Asunto"), "No me deja aprobar");
    await usuario.type(screen.getByLabelText("Mensaje"), "Al pulsar Aprobar no pasa nada");
    await usuario.type(screen.getByLabelText("Tu correo"), "yo@ejemplo.com");
    await usuario.click(screen.getByRole("checkbox", { name: /He leído y acepto/ }));
    await usuario.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    expect((await screen.findByTestId("referencia-contacto")).textContent).toMatch(/^SOP-/);
    await usuario.click(screen.getByRole("button", { name: "Enviar otro mensaje" }));
    expect(screen.getByLabelText("Asunto")).toHaveValue("");
  });
});
