// Pruebas de la página pública de denuncias (sin sesión, con la fuente de datos de ejemplo).
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaginaDenuncias } from "@/componentes/estructura/PaginaDenuncias";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { TITULAR_PRUEBA } from "./usuariosPrueba";

function renderizar() {
  return render(
    <Proveedores usuarioInicial={TITULAR_PRUEBA}>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <PaginaDenuncias />
      </ProveedorDatos>
    </Proveedores>,
  );
}

/** Rellena lo imprescindible. */
async function rellenar(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.type(
    screen.getByLabelText("¿Qué contenido es?"),
    "Una publicación con datos de un tercero",
  );
  await usuario.type(screen.getByLabelText(/¿Dónde está\?/), "https://ejemplo.org/p/1");
  await usuario.type(
    screen.getByLabelText("¿Por qué crees que es ilícito?"),
    "Publica un DNI sin consentimiento",
  );
}

/** Rellena también nombre y correo (obligatorios salvo en abuso sexual infantil). */
async function rellenarConDatos(usuario: ReturnType<typeof userEvent.setup>) {
  await rellenar(usuario);
  await usuario.type(screen.getByLabelText("Tu nombre"), "Ana Pérez");
  await usuario.type(screen.getByLabelText("Tu correo"), "yo@ejemplo.com");
}

beforeEach(() => localStorage.clear());

describe("Denuncias (página pública)", () => {
  it("el formulario pide lo que exige el DSA: contenido, dónde, por qué, nombre, correo y buena fe", () => {
    renderizar();
    expect(
      screen.getByRole("heading", { level: 1, name: "Notificar contenido ilícito" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Tu nombre")).toBeInTheDocument();
    expect(screen.getByLabelText("Tu correo")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: /explotación sexual de menores/ }),
    ).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Declaro de buena fe/ })).not.toBeChecked(); // nunca premarcada
    expect(screen.getByText(/mala fe reiterados pueden ser ignorados/)).toBeInTheDocument();
  });

  it("sin rellenar lo obligatorio o sin la declaración de buena fe, avisa y no envía", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(screen.getByRole("button", { name: "Enviar notificación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("marca la declaración de buena fe");
    await rellenar(usuario);
    await usuario.click(screen.getByRole("button", { name: "Enviar notificación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("marca la declaración de buena fe");
    expect(screen.queryByTestId("referencia-denuncia")).not.toBeInTheDocument();
  });

  it("sin marcar «he leído y acepto» no se envía y se avisa (la casilla nunca viene marcada)", async () => {
    const usuario = userEvent.setup();
    renderizar();
    expect(screen.getByRole("checkbox", { name: /He leído y acepto/ })).not.toBeChecked();
    await rellenarConDatos(usuario);
    await usuario.click(screen.getByRole("checkbox", { name: /Declaro de buena fe/ }));
    await usuario.click(screen.getByRole("button", { name: "Enviar notificación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("has leído y aceptas");
    expect(screen.queryByTestId("referencia-denuncia")).not.toBeInTheDocument();
    // Los enlaces van a nuestras páginas, no a Google; y el aviso de reCAPTCHA no enlaza a Google.
    const casilla = screen.getByRole("checkbox", { name: /He leído y acepto/ }).closest(".check")!;
    const enlaces = Array.from(casilla.querySelectorAll("a")).map((x) => x.getAttribute("href"));
    expect(enlaces).toEqual(["/legal/privacidad", "/legal/terminos"]);
    expect(screen.getByTestId("aviso-recaptcha")).toHaveTextContent("protegido por reCAPTCHA");
    expect(screen.getByTestId("aviso-recaptcha").querySelector("a")).toBeNull();
  });

  it("un correo mal escrito se avisa", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await rellenar(usuario);
    await usuario.type(screen.getByLabelText("Tu nombre"), "Ana Pérez");
    await usuario.click(screen.getByRole("checkbox", { name: /Declaro de buena fe/ }));
    await usuario.click(screen.getByRole("checkbox", { name: /He leído y acepto/ }));
    await usuario.type(screen.getByLabelText("Tu correo"), "no-es-correo");
    await usuario.click(screen.getByRole("button", { name: "Enviar notificación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("El correo no es válido");
  });

  it("sin nombre y correo NO se envía, salvo que sea abuso sexual infantil (DSA art. 16.2.c)", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await rellenar(usuario);
    await usuario.click(screen.getByRole("checkbox", { name: /Declaro de buena fe/ }));
    await usuario.click(screen.getByRole("checkbox", { name: /He leído y acepto/ }));
    await usuario.click(screen.getByRole("button", { name: "Enviar notificación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("tu nombre y tu correo");
    expect(screen.queryByTestId("referencia-denuncia")).not.toBeInTheDocument();
    // Con la excepción marcada, los campos pasan a ser opcionales y el aviso se envía sin ellos.
    await usuario.click(screen.getByRole("checkbox", { name: /explotación sexual de menores/ }));
    expect(screen.getByLabelText("Tu nombre (opcional)")).toBeInTheDocument();
    expect(screen.getByLabelText("Tu correo (opcional)")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Enviar notificación" }));
    expect((await screen.findByTestId("referencia-denuncia")).textContent).toMatch(/^DEN-/);
    expect(screen.getByText(/No has indicado correo/)).toBeInTheDocument();
  });

  it("con correo: el acuse promete escribir a ese correo; se puede enviar otra notificación", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await rellenarConDatos(usuario);
    await usuario.click(screen.getByRole("checkbox", { name: /Declaro de buena fe/ }));
    await usuario.click(screen.getByRole("checkbox", { name: /He leído y acepto/ }));
    await usuario.click(screen.getByRole("button", { name: "Enviar notificación" }));
    expect(
      await screen.findByText(/Te enviaremos el acuse de recibo y la decisión/),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Enviar otra notificación" }));
    expect(screen.getByLabelText("¿Qué contenido es?")).toHaveValue("");
    expect(screen.getByRole("checkbox", { name: /Declaro de buena fe/ })).not.toBeChecked();
  });

  it("anti-spam: tras varios envíos seguidos pide esperar", async () => {
    const usuario = userEvent.setup();
    renderizar();
    for (let n = 0; n < 5; n++) {
      await rellenarConDatos(usuario);
      await usuario.click(screen.getByRole("checkbox", { name: /Declaro de buena fe/ }));
      await usuario.click(screen.getByRole("checkbox", { name: /He leído y acepto/ }));
      await usuario.click(screen.getByRole("button", { name: "Enviar notificación" }));
      await usuario.click(await screen.findByRole("button", { name: "Enviar otra notificación" }));
    }
    await rellenarConDatos(usuario);
    await usuario.click(screen.getByRole("checkbox", { name: /Declaro de buena fe/ }));
    await usuario.click(screen.getByRole("checkbox", { name: /He leído y acepto/ }));
    await usuario.click(screen.getByRole("button", { name: "Enviar notificación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Espera un rato");
  }, 20_000);
});
