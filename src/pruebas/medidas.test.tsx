// Tests of the owner's measures on an account (suspend, reactivate, block, delete) with the sample source.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Usuarios } from "@/componentes/administracion/Usuarios";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { TITULAR_PRUEBA } from "./usuariosPrueba";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { es } from "@/i18n/es";
import { en } from "@/i18n/en";
import { CATEGORIAS_MODERACION } from "@/lib/categoriasModeracion";
import { CATEGORIAS } from "@/servidor/moderacion/transiciones";

type Usuario = ReturnType<typeof userEvent.setup>;

function renderizar() {
  return render(
    <Proveedores usuarioInicial={TITULAR_PRUEBA}>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <Usuarios />
      </ProveedorDatos>
    </Proveedores>,
  );
}

/** Searches for a person and opens their page ("Manage"). */
async function abrirFicha(u: Usuario, correo = "marta.garcia@") {
  await screen.findByText("Mostrando 10 de 41 usuarios");
  await u.type(screen.getByLabelText("Buscar por nombre o correo"), correo);
  await screen.findByText("Mostrando 1 de 1 usuarios");
  await u.click(screen.getByRole("button", { name: /Gestionar: / }));
  return screen.findByRole("heading", { name: "Medidas sobre la cuenta" });
}

const ventana = () => screen.getByRole("dialog", { name: /la cuenta de/ });

async function suspender(u: Usuario, categoria = "Spam / afiliación sin identificar") {
  await u.click(await screen.findByRole("button", { name: "Suspender…" }));
  const v = ventana();
  await u.selectOptions(within(v).getByLabelText("Categoría"), categoria);
  await u.type(within(v).getByLabelText("Tu contraseña"), "Una-clave-muy-larga-1");
  return v;
}

beforeEach(() => localStorage.clear());

describe("Medidas sobre una cuenta (interfaz del titular)", () => {
  it("al elegir la categoría se rellena la plantilla y se puede restaurar tras editarla", async () => {
    const u = userEvent.setup();
    renderizar();
    await abrirFicha(u);
    await u.click(screen.getByRole("button", { name: "Suspender…" }));
    const v = ventana();
    const area = within(v).getByLabelText(/Explicación para la persona/) as HTMLTextAreaElement;
    expect(area.value).toBe("");
    await u.selectOptions(
      within(v).getByLabelText("Categoría"),
      "Spam / afiliación sin identificar",
    );
    expect(area.value).toMatch(/^Hola\. Te escribimos/);
    expect(area.value).toMatch(/spam/);
    // If they edit it, changing category no longer overwrites it; "Restore the template" recovers it.
    await u.type(area, " Añadido.");
    await u.selectOptions(
      within(v).getByLabelText("Categoría"),
      "Otro incumplimiento de las Condiciones de uso",
    );
    expect(area.value).toMatch(/Añadido\.$/);
    await u.click(within(v).getByRole("button", { name: "Restaurar la plantilla" }));
    expect(area.value).not.toMatch(/Añadido/);
    expect(area.value).toMatch(/incumple las Condiciones de uso/);
    // Shows what the person will see.
    expect(within(v).getByText("Esto es lo que verá la persona")).toBeInTheDocument();
  });

  it("suspender: pide categoría y contraseña, y la lista pasa a «Suspendido»", async () => {
    const u = userEvent.setup();
    renderizar();
    await abrirFicha(u);
    await u.click(screen.getByRole("button", { name: "Suspender…" }));
    await u.click(within(ventana()).getByRole("button", { name: "Suspender…" }));
    expect(await within(ventana()).findByText("Elige una categoría.")).toBeInTheDocument();
    await u.click(within(ventana()).getByRole("button", { name: "Cancelar" }));

    const v = await suspender(u);
    await u.click(within(v).getByRole("button", { name: "Suspender…" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /la cuenta de/ })).toBeNull());
    // The page reloads: it now offers reactivate or block, and the history records the suspension.
    expect(await screen.findByRole("button", { name: "Reactivar…" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Suspender…" })).toBeNull();
    expect(screen.getByText("Suspensión", { selector: "b" })).toBeInTheDocument();
  });

  it("una contraseña incorrecta se explica y no aplica la medida", async () => {
    const u = userEvent.setup();
    renderizar();
    await abrirFicha(u);
    await u.click(screen.getByRole("button", { name: "Suspender…" }));
    const v = ventana();
    await u.selectOptions(
      within(v).getByLabelText("Categoría"),
      "Spam / afiliación sin identificar",
    );
    await u.type(within(v).getByLabelText("Tu contraseña"), "incorrecta");
    await u.click(within(v).getByRole("button", { name: "Suspender…" }));
    expect(await within(v).findByText("La contraseña no es correcta.")).toBeInTheDocument();
    expect(ventana()).toBeInTheDocument(); // still open: it was not applied
  });

  it("bloquear desde activa solo vale con una categoría crítica y pide escribir el correo", async () => {
    const u = userEvent.setup();
    renderizar();
    await abrirFicha(u);
    await u.click(screen.getByRole("button", { name: "Bloquear…" }));
    const v = ventana();
    await u.selectOptions(
      within(v).getByLabelText("Categoría"),
      "Spam / afiliación sin identificar",
    );
    await u.type(within(v).getByLabelText("Tu contraseña"), "Una-clave-muy-larga-1");
    await u.click(within(v).getByRole("button", { name: "Bloquear…" }));
    expect(
      await within(v).findByText(/Esta categoría no es crítica: primero suspende/),
    ).toBeInTheDocument();
    await u.selectOptions(within(v).getByLabelText("Categoría"), "Estafa / phishing");
    await u.click(within(v).getByRole("button", { name: "Bloquear…" }));
    expect(await within(v).findByText("El correo no coincide.")).toBeInTheDocument();
    await u.type(within(v).getByLabelText(/escribe el correo/), "marta.garcia@ejemplo.com");
    await u.click(within(v).getByRole("button", { name: "Bloquear…" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /la cuenta de/ })).toBeNull());
    // Blocked: deleting is now offered (and the list says so).
    expect(await screen.findByRole("button", { name: "Borrar cuenta…" })).toBeInTheDocument();
    expect(screen.getAllByText("Bloqueado").length).toBeGreaterThan(0);
  });

  it("borrar exige las dos casillas y saca a la persona de la lista", async () => {
    const u = userEvent.setup();
    renderizar();
    await abrirFicha(u);
    // First block (critical category).
    await u.click(screen.getByRole("button", { name: "Bloquear…" }));
    let v = ventana();
    await u.selectOptions(within(v).getByLabelText("Categoría"), "Estafa / phishing");
    await u.type(within(v).getByLabelText(/escribe el correo/), "marta.garcia@ejemplo.com");
    await u.type(within(v).getByLabelText("Tu contraseña"), "Una-clave-muy-larga-1");
    await u.click(within(v).getByRole("button", { name: "Bloquear…" }));
    await u.click(await screen.findByRole("button", { name: "Borrar cuenta…" }));
    v = ventana();
    await u.selectOptions(within(v).getByLabelText("Categoría"), "Estafa / phishing");
    await u.type(within(v).getByLabelText(/escribe el correo/), "marta.garcia@ejemplo.com");
    await u.type(within(v).getByLabelText("Tu contraseña"), "Una-clave-muy-larga-1");
    await u.click(within(v).getByRole("button", { name: "Borrar cuenta…" }));
    expect(await within(v).findByText("Marca las dos casillas.")).toBeInTheDocument();
    await u.click(within(v).getByLabelText(/He valorado si hay que conservar evidencia/));
    await u.click(within(v).getByLabelText(/Entiendo que borrar la cuenta/));
    await u.click(within(v).getByRole("button", { name: "Borrar cuenta…" }));
    expect(await screen.findByText("Ningún usuario coincide con la búsqueda.")).toBeInTheDocument();
  });

  it("reactivar con 2 avisos no deja elegir un tercer aviso", async () => {
    const u = userEvent.setup();
    renderizar();
    await abrirFicha(u);
    // Two rounds suspend → reactivate with a warning.
    for (let n = 1; n <= 2; n += 1) {
      const v = await suspender(u);
      await u.click(within(v).getByRole("button", { name: "Suspender…" }));
      await u.click(await screen.findByRole("button", { name: "Reactivar…" }));
      const r = ventana();
      await u.click(within(r).getByLabelText(new RegExp(`aviso ${n} de 3`)));
      await u.type(within(r).getByLabelText("Tu contraseña"), "Una-clave-muy-larga-1");
      await u.click(within(r).getByRole("button", { name: "Reactivar…" }));
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: /la cuenta de/ })).toBeNull(),
      );
      await screen.findByRole("button", { name: "Suspender…" });
    }
    const v = await suspender(u);
    await u.click(within(v).getByRole("button", { name: "Suspender…" }));
    await u.click(await screen.findByRole("button", { name: "Reactivar…" }));
    const r = ventana();
    expect(within(r).getByLabelText(/aviso 3 de 3/)).toBeDisabled();
    expect(within(r).getByText(/Ya tiene 2 avisos/)).toBeInTheDocument();
  });
});

describe("Coherencia de las categorías y los textos", () => {
  it("las 9 categorías del panel coinciden con las del servidor (id y gravedad)", () => {
    const panel = Object.fromEntries(CATEGORIAS_MODERACION.map((c) => [c.id, c.gravedad]));
    expect(panel).toEqual({ ...CATEGORIAS });
  });

  it("todas las claves ms*/mt*/mc* existen en español y en inglés", () => {
    const prefijo = /^(ms|mt|mc|sus)[A-Z_]/;
    const claves = (o: object) =>
      Object.keys(o)
        .filter((k) => prefijo.test(k))
        .sort();
    expect(claves(en)).toEqual(claves(es));
  });
});

describe("Señal de posible evasión (BE-12 a5)", () => {
  it("la lista marca a la cuenta, la ficha lo explica y, al revisarla, la etiqueta desaparece", async () => {
    const u = userEvent.setup();
    renderizar();
    await screen.findByText("Mostrando 10 de 41 usuarios");
    // Only one sample account has a pending signal.
    await u.type(screen.getByLabelText("Buscar por nombre o correo"), "carlos.garcia@");
    await screen.findByText("Mostrando 1 de 1 usuarios");
    expect(screen.getByText("Posible evasión")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: /Gestionar: / }));
    const seccion = await screen.findByTestId("senales-evasion");
    expect(within(seccion).getByText(/Coincidencia alta/)).toBeInTheDocument();
    expect(within(seccion).getByText(/No se ha limitado nada/)).toBeInTheDocument();
    // Hints to investigate: origin, invitation and time since the measure; never the IP.
    const contexto = within(seccion).getByTestId("contexto-evasion");
    expect(contexto).toHaveTextContent(/Coinciden 1 cuenta penalizada/);
    expect(contexto).toHaveTextContent(/Entró por una invitación tuya/);
    expect(seccion).toHaveTextContent(/alta 5 h después de la medida/);
    await u.click(within(seccion).getByRole("button", { name: "Marcar como revisada" }));
    await waitFor(() => expect(within(seccion).getByText("Revisada")).toBeInTheDocument());
    // None is pending any more: the list's label is removed without reloading.
    await waitFor(() => expect(screen.queryByText("Posible evasión")).not.toBeInTheDocument());
  });

  it("una cuenta sin señales no enseña la sección", async () => {
    const u = userEvent.setup();
    renderizar();
    await abrirFicha(u);
    expect(screen.queryByTestId("senales-evasion")).not.toBeInTheDocument();
  });
});

describe("Conservar como evidencia (BE-14)", () => {
  it("la medida se marca con un motivo de la lista («Otro» pide nota) y se puede soltar", async () => {
    const u = userEvent.setup();
    renderizar();
    await abrirFicha(u);
    const v = await suspender(u);
    await u.click(within(v).getByRole("button", { name: "Suspender…" }));
    await u.click(await screen.findByRole("button", { name: "Conservar como evidencia" }));
    // Without a reason it cannot be confirmed; "Other" requires writing a note.
    expect(screen.getByRole("button", { name: "Conservar" })).toBeDisabled();
    await u.selectOptions(screen.getByLabelText("Motivo"), "Otro");
    expect(screen.getByRole("button", { name: "Conservar" })).toBeDisabled();
    await u.type(screen.getByLabelText(/Nota/), "Denuncia presentada");
    expect(screen.getByRole("button", { name: "Conservar" })).toBeEnabled();
    await u.selectOptions(screen.getByLabelText("Motivo"), "Posible delito");
    expect(screen.queryByLabelText(/Nota/)).toBeNull();
    await u.click(screen.getByRole("button", { name: "Conservar" }));
    expect(await screen.findByText(/Conservada: Posible delito/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Soltar" }));
    expect(
      await screen.findByRole("button", { name: "Conservar como evidencia" }),
    ).toBeInTheDocument();
  });
});

describe("Aviso por correo de la medida (BE-17)", () => {
  /** Like `renderizar`, but with a source that says whether the email to the person went out or not. */
  function renderizarConAviso(personaAvisada: boolean) {
    const fuente = crearFuenteDatosMock(0);
    const original = fuente.usuarios.aplicarMedida.bind(fuente.usuarios);
    fuente.usuarios.aplicarMedida = async (id, s) => ({
      ...(await original(id, s)),
      personaAvisada,
    });
    return render(
      <Proveedores usuarioInicial={TITULAR_PRUEBA}>
        <ProveedorDatos fuente={fuente}>
          <Usuarios />
        </ProveedorDatos>
      </Proveedores>,
    );
  }

  it("si el correo no salió, el titular lo sabe; si salió, no hay aviso", async () => {
    for (const [avisada, texto] of [
      [false, true],
      [true, false],
    ] as const) {
      const u = userEvent.setup();
      const { unmount } = renderizarConAviso(avisada);
      await abrirFicha(u);
      const v = await suspender(u);
      await u.click(within(v).getByRole("button", { name: "Suspender…" }));
      await screen.findByRole("button", { name: "Reactivar…" });
      const hay = screen.queryByText(/No se pudo avisar por correo/) !== null;
      expect(hay).toBe(texto);
      unmount();
      localStorage.clear();
    }
  });
});
