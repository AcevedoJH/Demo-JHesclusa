// Pruebas de la bandeja con muchas publicaciones: orden, recuentos, miniaturas, desplegables y
// selector de publicaciones del móvil (barra fija, flechas y hoja). jsdom no aplica el CSS: se
// comprueban la estructura, los atributos y el comportamiento.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Bandeja } from "@/componentes/panel/Bandeja";
import { ProveedorBandeja } from "@/componentes/panel/ProveedorBandeja";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/inbox",
}));

function renderizar(fuente = crearFuenteDatosMock(0)) {
  return render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorBandeja>
          <Bandeja />
        </ProveedorBandeja>
      </ProveedorDatos>
    </Proveedores>,
  );
}

/** Títulos de la lista, en el orden en que se ven. */
const titulos = () =>
  Array.from(document.querySelectorAll(".list .item .t")).map((e) => e.textContent ?? "");
const primerasPalabras = (t: string) => t.split(" ").slice(0, 2).join(" ");
const orden = () => titulos().map(primerasPalabras);
const barra = () => screen.getByRole("button", { name: /^Elegir publicación/ });
const textoBarra = () => document.querySelector(".pk-state")?.textContent;

beforeEach(() => localStorage.clear());

describe("orden de la lista", () => {
  it("por defecto, Pendientes va por la fecha de publicación más próxima", async () => {
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    expect(orden()).toEqual(["3 ejercicios", "Rutina de", "Descanso activo:"]);
  });

  it("se puede cambiar el orden; se recuerda y se aplica la siguiente vez", async () => {
    const usuario = userEvent.setup();
    // El orden se guarda en la cuenta (punto 8): la siguiente visita lo recupera de ella.
    const fuente = crearFuenteDatosMock(0);
    const { unmount } = renderizar(fuente);
    await screen.findByRole("button", { name: /3 ejercicios/ });
    await usuario.click(screen.getByRole("button", { name: /Ordenar por/ }));
    await usuario.click(
      screen.getByRole("option", { name: "Fecha de publicación: más lejana primero" }),
    );
    expect(orden()).toEqual(["Descanso activo:", "Rutina de", "3 ejercicios"]);
    expect(localStorage.getItem("jah-orden-bandeja")).toBe("publish_desc");
    await waitFor(async () =>
      expect((await fuente.ajustes.obtener()).bandeja.orden).toBe("publish_desc"),
    );
    unmount();
    renderizar(fuente);
    await screen.findByRole("button", { name: /3 ejercicios/ });
    expect(orden()).toEqual(["Descanso activo:", "Rutina de", "3 ejercicios"]);
  });

  it("por fecha de entrada, las filas muestran cuándo entraron", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    await usuario.click(screen.getByRole("button", { name: /Ordenar por/ }));
    await usuario.click(
      screen.getByRole("option", { name: "Fecha de entrada: más antigua primero" }),
    );
    expect(orden()[0]).toBe("Descanso activo:");
    expect(document.querySelector(".list .item .meta")).toHaveTextContent(/hoy|ayer|hace/);
  });

  it("lo que se publica en menos de 24 h lo avisa en la fila", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    expect(screen.queryByText("Se publica en menos de 24 h")).not.toBeInTheDocument();
    await usuario.click(screen.getByRole("tab", { name: /^En cola/ }));
    expect(await screen.findByText("Se publica en menos de 24 h")).toBeInTheDocument();
  });
});

describe("recuentos y miniaturas", () => {
  it("el selector de estado de la hoja tiene los mismos recuentos que las pestañas", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    await usuario.click(screen.getByRole("button", { name: /Estado/ }));
    const opciones = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(opciones.map((o) => o.textContent)).toEqual([
      "Pendientes (3)",
      "En cola (1)",
      "Publicadas (1)",
      "Rechazadas (1)",
      "Fallidas (1)",
      "Todas (7)",
      "Papelera",
    ]);
  });

  it("cada fila muestra la foto en miniatura y, si no carga, vuelve al degradado", async () => {
    renderizar();
    const fila = (await screen.findByRole("button", { name: /3 ejercicios/ })) as HTMLElement;
    const foto = fila.querySelector("img.thumb-img") as HTMLImageElement;
    expect(foto.src).toBe("https://cdn.ejemplo.com/media/j-8f2a.jpg");
    expect(foto).toHaveAttribute("alt", "");
    expect(foto).toHaveAttribute("loading", "lazy");
    fireEvent.error(foto);
    expect(fila.querySelector("img.thumb-img")).toBeNull();
  });
});

describe("desplegable propio", () => {
  it("la lista aparece al abrir, marca la opción elegida y se cierra con Escape devolviendo el foco", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    const boton = screen.getByRole("button", { name: /Ordenar por/ });
    expect(boton).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await usuario.click(boton);
    expect(boton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("option", { name: /Automático/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(boton).toHaveFocus();
  });

  it("se maneja con el teclado: flechas y Intro", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    screen.getByRole("button", { name: /Ordenar por/ }).focus();
    await usuario.keyboard("{ArrowDown}"); // abre
    await usuario.keyboard("{ArrowDown}{Enter}"); // «publicación más próxima primero»
    expect(localStorage.getItem("jah-orden-bandeja")).toBe("publish_asc");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("pulsar fuera lo cierra", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    await usuario.click(screen.getByRole("button", { name: /Estado/ }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

describe("selector de publicaciones (móvil)", () => {
  it("Escape con un desplegable abierto cierra solo el desplegable, no la hoja", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    await usuario.click(barra());
    await usuario.click(screen.getByRole("button", { name: /Ordenar por/ }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("la barra dice el estado y «n de N»; las flechas cambian de publicación sin mover la página", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    const alDesplazar = vi.fn();
    Element.prototype.scrollIntoView = alDesplazar;
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    expect(textoBarra()).toBe("Pendientes · 1 de 3");
    const anterior = screen.getByRole("button", { name: "Publicación anterior" });
    const siguiente = screen.getByRole("button", { name: "Publicación siguiente" });
    expect(anterior).toBeDisabled();
    await usuario.click(siguiente);
    expect(textoBarra()).toBe("Pendientes · 2 de 3");
    expect(
      (screen.getByLabelText("Texto de la publicación") as HTMLTextAreaElement).value,
    ).toContain("Rutina de 5 minutos");
    await usuario.click(siguiente);
    expect(siguiente).toBeDisabled();
    await usuario.click(anterior);
    expect(textoBarra()).toBe("Pendientes · 2 de 3");
    expect(alDesplazar).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });

  it("la hoja se abre desde la barra, elegir una publicación la cierra y Escape también", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await usuario.click(barra());
    expect(barra()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: /Descanso activo/ }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(textoBarra()).toBe("Pendientes · 3 de 3");
    await usuario.click(barra());
    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(barra()).toHaveFocus();
  });

  it("cambiar de estado desde la hoja cambia la lista y la barra", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    await usuario.click(barra());
    await usuario.click(screen.getByRole("button", { name: /Estado/ }));
    await usuario.click(screen.getByRole("option", { name: "Todas (7)" }));
    await waitFor(() => expect(textoBarra()).toBe("Todas · 1 de 7"));
    expect(titulos()).toHaveLength(7);
  });

  it("al aprobar, se pasa a la SIGUIENTE publicación y no a la primera", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByRole("button", { name: /3 ejercicios/ });
    await usuario.click(screen.getByRole("button", { name: "Publicación siguiente" })); // «Rutina de 5 minutos»
    await usuario.click(screen.getByRole("button", { name: "Aprobar" }));
    await screen.findByText(/Aprobada: pasa a la cola/);
    await waitFor(() => expect(textoBarra()).toBe("Pendientes · 2 de 2"));
    expect(
      (screen.getByLabelText("Texto de la publicación") as HTMLTextAreaElement).value,
    ).toContain("Descanso activo");
  });
});
