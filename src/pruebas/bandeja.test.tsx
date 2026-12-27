// Approval inbox tests (full screen, with the sample data source).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Bandeja } from "@/componentes/panel/Bandeja";
import { Historial } from "@/componentes/panel/Historial";
import { ProveedorBandeja } from "@/componentes/panel/ProveedorBandeja";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { ErrorFuente } from "@/datos/errores";

// In tests there is no real Next.js router.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/inbox",
}));

/** Sample data source without pauses. The real-time subscription can be overridden to test conflicts. */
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

/** Current value of the detail's text area. */
const valorTexto = () =>
  (screen.getByLabelText("Texto de la publicación") as HTMLTextAreaElement).value;

/** Waits for the list to load and returns the button of a publication by its title. */
const item = (parte: string) => screen.findByRole("button", { name: new RegExp(parte) });

beforeEach(() => localStorage.clear());

/** Source whose first pending publication ("3 ejercicios") has the given media. */
function fuenteConMedio(url: string) {
  const base = crearFuenteDatosMock(0);
  const cambia = (p: { id: string; medio: { tipo: string; url: string } }) =>
    p.id === "j-8f2a" ? { ...p, medio: { ...p.medio, url } } : p;
  const f: FuenteDatos = {
    ...base,
    bandeja: {
      ...base.bandeja,
      listar: async () => (await base.bandeja.listar()).map(cambia),
      obtener: async (id) => cambia(await base.bandeja.obtener(id)),
    } as FuenteDatos["bandeja"],
  };
  return f;
}

/** Source whose first pending one ("3 ejercicios") carries the given file inspection. */
function fuenteConComprobacion(comprobacion: object | undefined) {
  const base = crearFuenteDatosMock(0);
  const cambia = <T extends { id: string }>(p: T): T =>
    p.id === "j-8f2a" ? { ...p, comprobacionMedio: comprobacion } : p;
  const f: FuenteDatos = {
    ...base,
    bandeja: {
      ...base.bandeja,
      listar: async () => (await base.bandeja.listar()).map(cambia),
      obtener: async (id) => cambia(await base.bandeja.obtener(id)),
    } as FuenteDatos["bandeja"],
  };
  return f;
}

describe("Bandeja: lo que midió el servidor al inspeccionar el archivo (MCP-10)", () => {
  it("muestra las medidas y lo que no se puede comprobar", async () => {
    renderizar();
    await item("3 ejercicios");
    expect(screen.getByTestId("media-check")).toHaveTextContent("1080×1350 px · 1.2 MB");
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("button", { name: "Publicación siguiente" }));
    await waitFor(() =>
      expect(screen.getByTestId("media-check")).toHaveTextContent(
        "1080×1920 px · 14.8 MB · 12.4 s · 30 fps · avc1",
      ),
    );
    expect(screen.getByTestId("media-check")).toHaveTextContent(
      /No se puede comprobar aquí: GOP cerrado/,
    );
  });

  it("si el servidor dice que no, avisa con sus motivos y no deja aprobar", async () => {
    renderizar(
      <Bandeja />,
      fuenteConComprobacion({
        ok: false,
        problemas: [{ codigo: "media_not_jpeg", mensaje: "No es un JPEG de verdad." }],
        avisos: [],
        medidas: {},
        sinVerificar: [],
        comprobadoEn: "2026-12-01T10:00:00.000Z",
      }),
    );
    await item("3 ejercicios");
    const aviso = await screen.findByText("Instagram no aceptaría este medio");
    expect(aviso.closest(".alert")).toHaveTextContent("No es un JPEG de verdad.");
    expect(screen.getByRole("button", { name: "Aprobar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Aprobar y publicar ya" })).toBeDisabled();
  });

  it("una propuesta anterior a la comprobación lo dice, y se puede aprobar", async () => {
    renderizar(<Bandeja />, fuenteConComprobacion(undefined));
    await item("3 ejercicios");
    expect(screen.getByText(/no inspeccionó este archivo/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aprobar" })).toBeEnabled();
  });

  it("si al aprobar el servidor ya no acepta el archivo, lo explica y la publicación sigue pendiente", async () => {
    const base = crearFuenteDatosMock(0);
    const f: FuenteDatos = {
      ...base,
      bandeja: {
        ...base.bandeja,
        aprobar: async () => {
          throw new ErrorFuente("medio_no_aceptado");
        },
      } as FuenteDatos["bandeja"],
    };
    const usuario = userEvent.setup();
    renderizar(<Bandeja />, f);
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Aprobar" }));
    expect(await screen.findByText(/ya no cumple lo que Instagram acepta/)).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Pendientes \(3\)/ })).toBeInTheDocument();
  });
});

describe("Bandeja: medios que Instagram no aceptaría (doc 34)", () => {
  it("avisa con los motivos y no deja aprobar ni aprobar y publicar ya", async () => {
    renderizar(<Bandeja />, fuenteConMedio("http://drive.google.com/file/d/x/view.png"));
    await item("3 ejercicios");
    const aviso = await screen.findByText("Instagram no aceptaría este medio");
    expect(aviso.closest(".alert")).toHaveTextContent(/https:\/\//);
    expect(aviso.closest(".alert")).toHaveTextContent(/enlace de «compartir»/);
    expect(aviso.closest(".alert")).toHaveTextContent(/\.jpg o \.jpeg/);
    expect(screen.getByRole("button", { name: "Aprobar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Aprobar y publicar ya" })).toBeDisabled();
    // It can be rejected or saved.
    expect(screen.getByRole("button", { name: "Rechazar" })).toBeEnabled();
  });

  it("con un medio correcto no hay aviso y se puede aprobar", async () => {
    renderizar();
    await item("3 ejercicios");
    expect(screen.queryByText("Instagram no aceptaría este medio")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aprobar" })).toBeEnabled();
  });

  it("avisa si el texto lleva más de 20 menciones", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    const texto = screen.getByLabelText("Texto de la publicación");
    fireEvent.change(texto, {
      target: { value: Array.from({ length: 21 }, (_, i) => `@u${i}`).join(" ") },
    });
    expect(await screen.findByText("Máximo 20 menciones (@) por publicación.")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Aprobar" }));
    expect(screen.queryByText(/Aprobada: pasa a la cola/)).not.toBeInTheDocument();
  });
});

describe("Bandeja", () => {
  it("muestra los contadores y las 3 publicaciones pendientes de aprobación", async () => {
    renderizar();
    await item("3 ejercicios");
    const lista = document.querySelector(".list") as HTMLElement;
    expect(within(lista).getAllByRole("button")).toHaveLength(3);
    // The pending tab says how many there are.
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveTextContent("Pendientes (3)");
  });

  it("la vista previa muestra la foto real desde su URL y vuelve al degradado si no carga", async () => {
    renderizar();
    await item("3 ejercicios");
    const vista = screen.getByRole("group", { name: "Vista previa" });
    const foto = vista.querySelector("img.ig-media-img") as HTMLImageElement;
    expect(foto).toBeTruthy();
    expect(foto.src).toBe("https://cdn.ejemplo.com/media/j-8f2a.jpg");
    fireEvent.error(foto);
    expect(vista.querySelector("img.ig-media-img")).toBeNull();
    expect(within(vista).getByText("Imagen")).toBeInTheDocument();
  });

  it("un Reel se previsualiza como vídeo desde su URL, indica si va al feed y vuelve al aviso si no carga", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await item("Rutina de 5 minutos"));
    const vista = screen.getByRole("group", { name: "Vista previa" });
    const video = vista.querySelector("video.ig-media-img") as HTMLVideoElement;
    expect(video).toBeTruthy();
    expect(video.getAttribute("src")).toBe("https://cdn.ejemplo.com/media/j-7c11.mp4");
    // Only the file header; with controls and WITH sound (what will be published must be audible), but
    // no autoplay: nothing plays until the person decides.
    expect(video.getAttribute("preload")).toBe("metadata");
    expect(video.muted).toBe(false);
    expect(video.autoplay).toBe(false);
    expect(video.controls).toBe(true);
    expect(vista.querySelector("img.ig-media-img")).toBeNull();
    expect(screen.getByTestId("reel-feed")).toHaveTextContent("también se mostrará en el feed");
    fireEvent.error(video);
    expect(vista.querySelector("video")).toBeNull();
    expect(within(vista).getByText("▶ Reel")).toBeInTheDocument();
    expect(within(vista).getByText("No se pudo cargar el vídeo desde su URL.")).toBeInTheDocument();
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
    // A Reel has no alternative text.
    expect(screen.queryByLabelText("Texto alternativo")).not.toBeInTheDocument();
  });

  it("los filtros cambian la lista: «En cola» muestra las aprobadas y «Todas» las 7", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("tab", { name: /^En cola/ }));
    expect(await item("Estiramientos de cadera")).toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: /^Todas/ }));
    expect(
      within(document.querySelector(".list") as HTMLElement).getAllByRole("button"),
    ).toHaveLength(7);
  });

  it("pasarse de hashtags marca el contador y bloquea el guardado con un aviso", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    const texto = screen.getByLabelText("Texto de la publicación");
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
    const texto = screen.getByLabelText("Texto de la publicación");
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
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveTextContent("Pendientes (2)"),
    );
    await usuario.click(screen.getByRole("tab", { name: /^En cola/ }));
    expect(await item("3 ejercicios")).toBeInTheDocument();
  });

  it("deshacer la aprobación: la publicación vuelve a «Pendientes», editable y con el contador recuperado", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Aprobar" }));
    await usuario.click(await screen.findByRole("tab", { name: /^En cola/ }));
    await usuario.click(await item("3 ejercicios"));
    // Queued: it is explained and offers going back; it can no longer be edited.
    // No redundant text: the button already says it all.
    expect(screen.queryByText(/Está aprobada y en cola/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Texto de la publicación")).toBeDisabled();
    await usuario.click(screen.getByRole("button", { name: "Volver a pendiente de aprobación" }));
    expect(await screen.findByText("Vuelve a estar pendiente de aprobación")).toBeInTheDocument();
    // It is shown in "Pending", selected and editable again.
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await waitFor(() => expect(screen.getByLabelText("Texto de la publicación")).toBeEnabled());
    expect(screen.getByRole("button", { name: "Aprobar" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveTextContent("Pendientes (3)");
  });

  it("«Publicar ya» en la cola: pide confirmación y, al confirmar, la publicación sale sin esperar a su fecha", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Aprobar" }));
    await usuario.click(await screen.findByRole("tab", { name: /^En cola/ }));
    await usuario.click(await item("3 ejercicios"));
    await usuario.click(screen.getByRole("button", { name: "Publicar ya" }));
    // Mandatory confirmation and without "Do not show again" (it cannot be undone).
    const modal = await screen.findByRole("dialog", { name: "Publicar ahora" });
    expect(within(modal).queryByText(/No volver a mostrar/)).not.toBeInTheDocument();
    // Cancelling does nothing: it stays queued.
    await usuario.click(within(modal).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Publicar ya" })).toBeInTheDocument();
    // Confirm: approved with "publish now".
    await usuario.click(screen.getByRole("button", { name: "Publicar ya" }));
    const modal2 = await screen.findByRole("dialog", { name: "Publicar ahora" });
    await usuario.click(within(modal2).getByRole("button", { name: "Publicar ya" }));
    expect(
      await screen.findByText(/Aprobada: se publicará en el próximo ciclo/),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("rechazadas: tienen su pestaña, «Todas» las mezcla con su etiqueta, y «Volver a pendiente» devuelve la publicación a revisión", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    // Reject it.
    await usuario.click(screen.getByRole("button", { name: "Rechazar" }));
    const modal = await screen.findByRole("dialog", { name: "Rechazar publicación" });
    await usuario.type(within(modal).getByLabelText(/Comentario/), "Me equivoqué");
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // It appears in its tab, with its label, and also in "All" (with the same label).
    await usuario.click(screen.getByRole("tab", { name: /^Rechazadas/ }));
    await usuario.click(await item("3 ejercicios"));
    expect(screen.getAllByText("Rechazada").length).toBeGreaterThan(0);
    await usuario.click(screen.getByRole("tab", { name: /^Todas/ }));
    expect(await item("3 ejercicios")).toHaveTextContent("Rechazada");
    await usuario.click(screen.getByRole("tab", { name: /^Rechazadas/ }));
    await usuario.click(await item("3 ejercicios"));

    // "Back to pending": the rejection is removed and it is shown in "Pending", editable, with the counter recovered.
    await usuario.click(screen.getByRole("button", { name: "Volver a pendiente" }));
    expect(await screen.findByText(/Vuelve a estar pendiente de aprobación/)).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await waitFor(() => expect(screen.getByLabelText("Texto de la publicación")).toBeEnabled());
    expect(screen.queryByText("Me equivoqué")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveTextContent("Pendientes (3)");
    // And it is no longer in "Rejected".
    await usuario.click(screen.getByRole("tab", { name: /^Rechazadas/ }));
    expect(screen.queryByRole("button", { name: /3 ejercicios/ })).not.toBeInTheDocument();
  });

  it("fallidas: tienen su pestaña propia, separada de las rechazadas, con su error", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("tab", { name: /^Fallidas/ }));
    const fallida = (await screen.findAllByRole("button", { name: /./ })).find((b) =>
      b.className.includes("item"),
    );
    expect(fallida).toBeDefined();
    await usuario.click(fallida!);
    expect(screen.getAllByText("Fallida").length).toBeGreaterThan(0);
    // A technical error is not confused with a decision: it does not offer the actions of the rejected ones.
    expect(screen.queryByRole("button", { name: "Volver a pendiente" })).not.toBeInTheDocument();
    // And it does not appear in "Rejected".
    await usuario.click(screen.getByRole("tab", { name: /^Rechazadas/ }));
    expect(screen.queryByText("Fallida")).not.toBeInTheDocument();
  });

  it("fallidas: «Reintentar» avisa de comprobar Instagram y la devuelve a «Pendientes» sin el error", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("tab", { name: /^Fallidas/ }));
    const fallida = (await screen.findAllByRole("button", { name: /./ })).find((b) =>
      b.className.includes("item"),
    );
    await usuario.click(fallida!);
    expect(
      screen.getByText(/comprueba en Instagram que NO llegó a publicarse/),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText(/se ha quitado el error/)).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveTextContent("Pendientes (4)");
    // It is no longer in "Failed".
    expect(screen.getByRole("tab", { name: "Fallidas" })).toBeInTheDocument();
  });

  it("reprogramar una rechazada en un paso: «poner en cola» la deja aprobada con la fecha nueva", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Rechazar" }));
    const modal = await screen.findByRole("dialog", { name: "Rechazar publicación" });
    await usuario.type(within(modal).getByLabelText(/Comentario/), "Caducada");
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await usuario.click(screen.getByRole("tab", { name: /^Rechazadas/ }));
    await usuario.click(await item("3 ejercicios"));

    const fecha = screen.getByLabelText("Nueva fecha de publicación");
    const dentroDeUnaSemana = new Date(Date.now() + 7 * 86_400_000);
    const p = (n: number) => String(n).padStart(2, "0");
    const valor = `${dentroDeUnaSemana.getFullYear()}-${p(dentroDeUnaSemana.getMonth() + 1)}-${p(dentroDeUnaSemana.getDate())}T10:30`;
    fireEvent.change(fecha, { target: { value: valor } });
    await usuario.click(screen.getByRole("button", { name: "Reprogramar y poner en cola" }));
    expect(await screen.findByText("Reprogramada y aprobada: pasa a la cola")).toBeInTheDocument();
    // It is no longer in "Rejected"; it is in "Queued", with its new date, and still approved (not published).
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /^En cola/ })).toHaveTextContent("En cola (2)"),
    );
    await usuario.click(screen.getByRole("tab", { name: /^En cola/ }));
    expect(await item("3 ejercicios")).toBeInTheDocument();
  });

  it("reprogramar una rechazada «y volver a pendiente»: queda en Pendientes con la fecha nueva, sin aprobar", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Rechazar" }));
    const modal = await screen.findByRole("dialog", { name: "Rechazar publicación" });
    await usuario.type(within(modal).getByLabelText(/Comentario/), "Caducada");
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await usuario.click(screen.getByRole("tab", { name: /^Rechazadas/ }));
    await usuario.click(await item("3 ejercicios"));
    await usuario.click(screen.getByRole("button", { name: "Reprogramar y volver a pendiente" }));
    expect(
      await screen.findByText("Reprogramada: vuelve a estar pendiente de aprobación"),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveTextContent("Pendientes (3)");
  });

  it("solo lo rechazado ofrece «Volver a pendiente» (ni lo publicado ni lo pendiente)", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    expect(screen.queryByRole("button", { name: "Volver a pendiente" })).not.toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: /^Publicadas/ }));
    await usuario.click(await item("Mitos sobre el dolor lumbar"));
    expect(screen.queryByRole("button", { name: "Volver a pendiente" })).not.toBeInTheDocument();
  });

  it("una publicación ya publicada no ofrece deshacer", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("tab", { name: /^Todas/ }));
    await usuario.click(await item("Mitos sobre el dolor lumbar"));
    expect(
      screen.queryByRole("button", { name: "Volver a pendiente de aprobación" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Está aprobada y en cola/)).not.toBeInTheDocument();
  });

  it("hay pestañas Pendientes, En cola, Publicadas, Rechazadas, Todas y Papelera; «Publicadas» solo trae las publicadas", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    const pestanas = screen.getAllByRole("tab").map((x) => x.textContent);
    // Each tab says how many publications it has (only if there are any, like the bin).
    expect(pestanas).toEqual([
      "Pendientes (3)",
      "En cola (1)",
      "Publicadas (1)",
      "Rechazadas (1)",
      "Fallidas (1)",
      "Todas (7)",
      "Papelera",
    ]);
    await usuario.click(screen.getByRole("tab", { name: /^Publicadas/ }));
    expect(await item("Mitos sobre el dolor lumbar")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /3 ejercicios/ })).not.toBeInTheDocument();
    expect(screen.getAllByText("Publicada").length).toBeGreaterThan(0);
  });

  it("enviar a la papelera: pide confirmación, la publicación sale de las demás pestañas y de los contadores, y aparece en la Papelera", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Enviar a la papelera" }));
    const modal = await screen.findByRole("dialog", { name: "Enviar a la papelera" });
    expect(modal).toHaveTextContent("Podrás restaurarla desde la Papelera");
    await usuario.click(within(modal).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveTextContent("Pendientes (3)"); // nothing has moved
    await usuario.click(screen.getByRole("button", { name: "Enviar a la papelera" }));
    await usuario.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Enviar a la papelera",
      }),
    );
    expect(await screen.findByText("Enviada a la papelera")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveTextContent("Pendientes (2)"),
    );
    expect(screen.queryByRole("button", { name: /3 ejercicios/ })).not.toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: /^Todas/ }));
    expect(screen.queryByRole("button", { name: /3 ejercicios/ })).not.toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: "Papelera (1)" }));
    expect(await item("3 ejercicios")).toBeInTheDocument();
    expect(screen.getAllByText("En la papelera").length).toBeGreaterThan(0);
    // In the bin nothing is edited or approved.
    expect(screen.queryByRole("button", { name: "Aprobar" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Texto de la publicación")).toBeDisabled();
  });

  it("una publicación en cola avisa de que dejará de estarlo; una publicada, de que NO se borra de Instagram", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("tab", { name: /^En cola/ }));
    await usuario.click(await item("Estiramientos de cadera"));
    await usuario.click(screen.getByRole("button", { name: "Enviar a la papelera" }));
    expect(await screen.findByText(/dejará de estar en cola/)).toBeInTheDocument();
    await usuario.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }),
    );
    await usuario.click(screen.getByRole("tab", { name: /^Publicadas/ }));
    await usuario.click(await item("Mitos sobre el dolor lumbar"));
    await usuario.click(screen.getByRole("button", { name: "Enviar a la papelera" }));
    expect(await screen.findByText(/NO la borra de Instagram/)).toBeInTheDocument();
  });

  it("restaurar: lo que estaba pendiente vuelve a Pendientes; lo que estaba en cola vuelve como pendiente de aprobación", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("tab", { name: /^En cola/ }));
    await usuario.click(await item("Estiramientos de cadera"));
    await usuario.click(screen.getByRole("button", { name: "Enviar a la papelera" }));
    await usuario.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Enviar a la papelera",
      }),
    );
    await usuario.click(await screen.findByRole("tab", { name: "Papelera (1)" }));
    await usuario.click(await item("Estiramientos de cadera"));
    expect(screen.getByText(/Está en la papelera desde/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Restaurar" }));
    expect(
      await screen.findByText(/Restaurada como «pendiente de aprobación»/),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(await item("Estiramientos de cadera")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aprobar" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Papelera" })).toBeInTheDocument(); // no counter any more
  });

  it("se puede enviar a la papelera, restaurar y volver a enviar la misma publicación sin falsos conflictos de versión", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    for (let vuelta = 0; vuelta < 2; vuelta++) {
      await usuario.click(screen.getByRole("button", { name: "Enviar a la papelera" }));
      await usuario.click(
        within(await screen.findByRole("dialog")).getByRole("button", {
          name: "Enviar a la papelera",
        }),
      );
      await usuario.click(await screen.findByRole("tab", { name: "Papelera (1)" }));
      await usuario.click(await item("3 ejercicios"));
      await usuario.click(screen.getByRole("button", { name: "Restaurar" }));
      await screen.findAllByText("Publicación restaurada");
      expect(screen.queryByText(/Otra persona ha cambiado/)).not.toBeInTheDocument();
      expect(await item("3 ejercicios")).toBeInTheDocument();
    }
  });

  it("eliminar definitivamente: confirmación aparte; la publicación desaparece para siempre", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Enviar a la papelera" }));
    await usuario.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Enviar a la papelera",
      }),
    );
    await usuario.click(await screen.findByRole("tab", { name: "Papelera (1)" }));
    await usuario.click(await item("3 ejercicios"));
    await usuario.click(screen.getByRole("button", { name: "Eliminar definitivamente" }));
    const modal = await screen.findByRole("dialog", { name: "Eliminar definitivamente" });
    expect(modal).toHaveTextContent("no se podrá recuperar");
    await usuario.click(within(modal).getByRole("button", { name: "Cancelar" }));
    expect(screen.getByText(/Está en la papelera/)).toBeInTheDocument(); // cancelling does not delete
    await usuario.click(screen.getByRole("button", { name: "Eliminar definitivamente" }));
    await usuario.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Eliminar definitivamente",
      }),
    );
    expect(await screen.findByText("Publicación eliminada para siempre")).toBeInTheDocument();
    expect(await screen.findByText("La papelera está vacía.")).toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: /^Todas/ }));
    expect(screen.queryByRole("button", { name: /3 ejercicios/ })).not.toBeInTheDocument();
  });

  it("vaciar la papelera: pide confirmación y elimina todo lo que hay", async () => {
    const usuario = userEvent.setup();
    renderizar();
    for (const titulo of ["3 ejercicios", "Rutina de 5 minutos"]) {
      await usuario.click(await item(titulo));
      await usuario.click(screen.getByRole("button", { name: "Enviar a la papelera" }));
      await usuario.click(
        within(await screen.findByRole("dialog")).getByRole("button", {
          name: "Enviar a la papelera",
        }),
      );
      await screen.findAllByText("Enviada a la papelera");
    }
    await usuario.click(await screen.findByRole("tab", { name: "Papelera (2)" }));
    await usuario.click(screen.getByRole("button", { name: "Vaciar la papelera" }));
    const modal = await screen.findByRole("dialog", { name: "Vaciar la papelera" });
    expect(modal).toHaveTextContent("Se eliminarán para siempre las 2 publicaciones");
    await usuario.click(within(modal).getByRole("button", { name: "Vaciar la papelera" }));
    expect(await screen.findByText("Papelera vaciada")).toBeInTheDocument();
    expect(screen.getByText("La papelera está vacía.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Vaciar la papelera" })).not.toBeInTheDocument();
  });

  it("rechazar exige un motivo, que luego se muestra en la publicación", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Rechazar" }));
    const modal = await screen.findByRole("dialog", { name: "Rechazar publicación" });
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    expect(await screen.findByText("El motivo es obligatorio")).toBeInTheDocument();
    await usuario.type(within(modal).getByLabelText(/Comentario/), "Falta el logotipo");
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    expect(await screen.findByText(/Rechazada\. El agente verá el motivo/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: /^Todas/ }));
    await usuario.click(await item("3 ejercicios"));
    expect(screen.getByText(/Falta el logotipo/)).toBeInTheDocument();
  });

  it("rechazar con un motivo de la lista no obliga a escribir; el comentario lo amplía; «otro» exige escribir", async () => {
    const usuario = userEvent.setup();
    const { f, bandeja } = fuente();
    const rechazar = vi.spyOn(bandeja, "rechazar");
    renderizar(<Bandeja />, f);
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Rechazar" }));
    const modal = await screen.findByRole("dialog", { name: "Rechazar publicación" });
    // No reason chosen by default and no text: not allowed.
    expect(within(modal).getByRole("combobox")).toHaveTextContent("Elige un motivo");
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    expect(await screen.findByText("El motivo es obligatorio")).toBeInTheDocument();
    expect(rechazar).not.toHaveBeenCalled();
    // "Other reason" without writing is not allowed either.
    await usuario.click(within(modal).getByRole("combobox"));
    await usuario.click(screen.getByRole("option", { name: /Otro motivo/ }));
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    expect(rechazar).not.toHaveBeenCalled();
    // A reason from the list is enough, without writing anything.
    await usuario.click(within(modal).getByRole("combobox"));
    await usuario.click(screen.getByRole("option", { name: /Mala calidad/ }));
    await usuario.type(within(modal).getByLabelText(/Comentario/), "El vídeo sale borroso");
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    await waitFor(() => expect(rechazar).toHaveBeenCalledTimes(1));
    expect(rechazar.mock.calls[0]![2]).toBe(
      "Mala calidad de imagen o vídeo: El vídeo sale borroso",
    );
  });

  it("rechazar solo con el motivo de la lista envía ese texto tal cual", async () => {
    const usuario = userEvent.setup();
    const { f, bandeja } = fuente();
    const rechazar = vi.spyOn(bandeja, "rechazar");
    renderizar(<Bandeja />, f);
    await item("3 ejercicios");
    await usuario.click(screen.getByRole("button", { name: "Rechazar" }));
    const modal = await screen.findByRole("dialog", { name: "Rechazar publicación" });
    await usuario.click(within(modal).getByRole("combobox"));
    await usuario.click(screen.getByRole("option", { name: /Mala calidad/ }));
    await usuario.click(within(modal).getByRole("button", { name: "Rechazar" }));
    await waitFor(() => expect(rechazar).toHaveBeenCalledTimes(1));
    expect(rechazar.mock.calls[0]![2]).toBe("Mala calidad de imagen o vídeo");
  });

  it("si otra persona cambia la publicación mientras se edita, se avisa SIN borrar lo escrito", async () => {
    const usuario = userEvent.setup();
    const { f, bandeja } = fuente();
    renderizar(<Bandeja />, f);
    await item("3 ejercicios");
    const texto = screen.getByLabelText("Texto de la publicación");
    await usuario.type(texto, " (mi cambio)");
    bandeja.demo?.simularCambioAjeno("j-8f2a"); // arrives in real time
    expect(await screen.findByText(/mientras la editabas/)).toBeInTheDocument();
    expect(valorTexto()).toContain("(mi cambio)");
  });

  it("si el aviso en tiempo real no llega, al guardar el servidor detecta el conflicto y recarga la última versión", async () => {
    const usuario = userEvent.setup();
    const { f, bandeja } = fuente({ sinTiempoReal: true });
    renderizar(<Bandeja />, f);
    await item("3 ejercicios");
    const texto = screen.getByLabelText("Texto de la publicación");
    await usuario.type(texto, " (mi cambio)");
    bandeja.demo?.simularCambioAjeno("j-8f2a"); // changes on the server; this screen does not find out
    await usuario.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(
      await screen.findByText(
        /Otra persona ha cambiado esta publicación\. Se ha cargado la última versión/,
      ),
    ).toBeInTheDocument();
    // The server's version was loaded (with the other person's text) and the draft was reset.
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
    expect(screen.getByRole("tab", { name: /^Pendientes/ })).toHaveTextContent("Pendientes (4)");
  });
});

describe("Historial", () => {
  it("lista todas las publicaciones con su estado y el detalle del rechazo o del error", async () => {
    renderizar(<Historial />);
    expect(
      await screen.findByText("Mitos sobre el dolor lumbar que debes olvidar."),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(8); // header + 7
    expect(screen.getByText(/falta el logotipo/i)).toBeInTheDocument();
    expect(screen.getByText(/formato no admitido/i)).toBeInTheDocument();
  });
});
