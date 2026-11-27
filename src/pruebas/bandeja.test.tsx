// Pruebas de la bandeja de aprobación (pantalla completa, con la fuente de datos de ejemplo).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Bandeja } from "@/componentes/panel/Bandeja";
import { Historial } from "@/componentes/panel/Historial";
import { ProveedorBandeja } from "@/componentes/panel/ProveedorBandeja";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

// En las pruebas no hay enrutador real de Next.js.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/inbox",
}));

/** Fuente de datos de ejemplo sin pausas. Se puede anular la suscripción en tiempo real para probar conflictos. */
function fuente(opciones: { sinTiempoReal?: boolean } = {}) {
  const base = crearFuenteDatosMock(0);
  const bandeja = base.bandeja;
  const f: FuenteDatos = {
    ...base,
    bandeja: opciones.sinTiempoReal ? { ...bandeja, suscribir: () => () => {} } : bandeja,
  };
  return { f, bandeja };
}

function renderizar(pantalla = <Bandeja />, f: FuenteDatos = fuente().f) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={f}>
        <ProveedorBandeja>{pantalla}</ProveedorBandeja>
      </ProveedorDatos>
    </Proveedores>,
  );
}

/** Valor actual del área de texto del detalle. */
const valorTexto = () => (screen.getByLabelText("Texto (caption)") as HTMLTextAreaElement).value;

/** Espera a que cargue la lista y devuelve el botón de una publicación por su título. */
const item = (parte: string) => screen.findByRole("button", { name: new RegExp(parte) });

beforeEach(() => localStorage.clear());

describe("Bandeja", () => {
  it("muestra los contadores y las 3 publicaciones pendientes de aprobación", async () => {
    renderizar();
    await item("3 ejercicios");
    const lista = document.querySelector(".list") as HTMLElement;
    expect(within(lista).getAllByRole("button")).toHaveLength(3);
    // El primer contador es el de pendientes de aprobación.
    expect(document.querySelector(".stat .n")).toHaveTextContent("3");
  });

  it("muestra el aviso de que el token de Instagram caduca pronto", async () => {
    renderizar();
    await item("3 ejercicios");
    expect(screen.getByText(/caduca en/)).toHaveTextContent("9 días");
  });

  it("la primera publicación aparece seleccionada con su vista previa y sus contadores", async () => {
    renderizar();
    await item("3 ejercicios");
    expect(screen.getByRole("group", { name: "Vista previa" })).toBeInTheDocument();
    expect(valorTexto()).toContain("3 ejercicios");
    expect(screen.getByText(/caracteres/)).toBeInTheDocument();
    expect(screen.getByText("5 / 30 hashtags")).toBeInTheDocument();
  });

  it("al elegir otra publicación se muestra la suya", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await item("Rutina de 5 minutos"));
    expect(valorTexto()).toContain("Rutina de 5 minutos");
    // Un Reel no tiene texto alternativo.
    expect(screen.queryByLabelText("Texto alternativo")).not.toBeInTheDocument();
  });

  it("los filtros cambian la lista: «En cola» muestra las aprobadas y «Todas» las 7", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("tab", { name: "En cola" }));
    expect(await item("Estiramientos de cadera")).toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: "Todas" }));
    expect(
      within(document.querySelector(".list") as HTMLElement).getAllByRole("button"),
    ).toHaveLength(7);
  });

  it("pasarse de hashtags marca el contador y bloquea el guardado con un aviso", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    const texto = screen.getByLabelText("Texto (caption)");
    await usuario.clear(texto);
    await usuario.click(texto);
    await usuario.paste(Array.from({ length: 31 }, (_, i) => `#t${i}`).join(" "));
    expect(screen.getByText("31 / 30 hashtags")).toHaveClass("over");
    await usuario.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(
      await screen.findByText("Revisa los límites de caracteres/hashtags"),
    ).toBeInTheDocument();
  });

  it("guardar un cambio válido sube la versión y deja el historial de ediciones", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    const texto = screen.getByLabelText("Texto (caption)");
    await usuario.clear(texto);
    await usuario.type(texto, "Texto corregido");
    await usuario.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Cambios guardados (v2)")).toBeInTheDocument();
    expect(await screen.findByText(/j-8f2a · v2/)).toBeInTheDocument();
    expect(screen.getByText("Historial de ediciones")).toBeInTheDocument();
    expect(screen.getByText(/Editado por Titular/)).toBeInTheDocument();
  });

  it("aprobar mueve la publicación a «En cola» y baja el contador de pendientes", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Aprobar" }));
    expect(await screen.findByText(/Aprobada: pasa a la cola/)).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector(".stat .n")).toHaveTextContent("2"));
    await usuario.click(screen.getByRole("tab", { name: "En cola" }));
    expect(await item("3 ejercicios")).toBeInTheDocument();
  });

  it("deshacer la aprobación: la publicación vuelve a «Pendientes», editable y con el contador recuperado", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Aprobar" }));
    await usuario.click(await screen.findByRole("tab", { name: "En cola" }));
    await usuario.click(await item("3 ejercicios"));
    // En cola: se explica y ofrece la vuelta atrás; ya no se puede editar.
    // Sin texto redundante: el botón ya lo dice todo.
    expect(screen.queryByText(/Está aprobada y en cola/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Texto (caption)")).toBeDisabled();
    await usuario.click(screen.getByRole("button", { name: "Volver a pendiente de aprobación" }));
    expect(await screen.findByText("Vuelve a estar pendiente de aprobación")).toBeInTheDocument();
    // Se muestra en «Pendientes», seleccionada y editable otra vez.
    expect(screen.getByRole("tab", { name: "Pendientes" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await waitFor(() => expect(screen.getByLabelText("Texto (caption)")).toBeEnabled());
    expect(screen.getByRole("button", { name: "Aprobar" })).toBeInTheDocument();
    expect(document.querySelector(".stat .n")).toHaveTextContent("3");
  });

  it("una publicación ya publicada no ofrece deshacer", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("tab", { name: "Todas" }));
    await usuario.click(await item("Mitos sobre el dolor lumbar"));
    expect(
      screen.queryByRole("button", { name: "Volver a pendiente de aprobación" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Está aprobada y en cola/)).not.toBeInTheDocument();
  });

  it("rechazar exige un motivo, que luego se muestra en la publicación", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Rechazar" }));
    const modal = await screen.findByRole("dialog", { name: "Rechazar publicación" });
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    expect(await screen.findByText("El motivo es obligatorio")).toBeInTheDocument();
    await usuario.type(within(modal).getByLabelText(/Motivo/), "Falta el logotipo");
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    expect(await screen.findByText(/Rechazada\. El agente verá el motivo/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: "Todas" }));
    await usuario.click(await item("3 ejercicios"));
    expect(screen.getByText(/Falta el logotipo/)).toBeInTheDocument();
  });

  it("si otra persona cambia la publicación mientras se edita, se avisa SIN borrar lo escrito", async () => {
    const usuario = userEvent.setup();
    const { f, bandeja } = fuente();
    renderizar(<Bandeja />, f);
    await item("3 ejercicios");
    const texto = screen.getByLabelText("Texto (caption)");
    await usuario.type(texto, " (mi cambio)");
    bandeja.demo?.simularCambioAjeno("j-8f2a"); // llega por tiempo real
    expect(await screen.findByText(/mientras la editabas/)).toBeInTheDocument();
    expect(valorTexto()).toContain("(mi cambio)");
  });

  it("si el aviso en tiempo real no llega, al guardar el servidor detecta el conflicto y recarga la última versión", async () => {
    const usuario = userEvent.setup();
    const { f, bandeja } = fuente({ sinTiempoReal: true });
    renderizar(<Bandeja />, f);
    await item("3 ejercicios");
    const texto = screen.getByLabelText("Texto (caption)");
    await usuario.type(texto, " (mi cambio)");
    bandeja.demo?.simularCambioAjeno("j-8f2a"); // cambia en el servidor; esta pantalla no se entera
    await usuario.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(
      await screen.findByText(
        /Otra persona ha cambiado esta publicación\. Se ha cargado la última versión/,
      ),
    ).toBeInTheDocument();
    // Se cargó la versión del servidor (con el texto de la otra persona) y el borrador se reinició.
    await waitFor(() => expect(valorTexto()).toContain("(añadido por otra persona)"));
  });

  it("una propuesta nueva del agente aparece sola en la lista", async () => {
    const { f, bandeja } = fuente();
    renderizar(<Bandeja />, f);
    await item("3 ejercicios");
    bandeja.demo?.simularNuevaPropuesta();
    expect(
      await screen.findByRole("button", { name: /Propuesta nueva del agente/ }),
    ).toBeInTheDocument();
    expect(document.querySelector(".stat .n")).toHaveTextContent("4");
  });
});

describe("Historial", () => {
  it("lista todas las publicaciones con su estado y el detalle del rechazo o del error", async () => {
    renderizar(<Historial />);
    expect(
      await screen.findByText("Mitos sobre el dolor lumbar que debes olvidar."),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(8); // cabecera + 7
    expect(screen.getByText(/falta el logotipo/i)).toBeInTheDocument();
    expect(screen.getByText(/formato no admitido/i)).toBeInTheDocument();
  });
});
