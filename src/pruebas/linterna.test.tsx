// «Linterna» del sitio público: el resplandor que sigue al ratón dentro de las tarjetas (doc 35, 2026-12-17).
// Se prueba la mitad JavaScript (que `--mx`/`--my` lleguen a cada tarjeta); la mitad CSS se comprueba en el navegador.
import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { Portada } from "@/componentes/sitio/Portada";
import { crearFuenteDatosMock } from "@/datos/mock";

function renderizar(ui: React.ReactNode) {
  return render(<Proveedores fuente={crearFuenteDatosMock(0)}>{ui}</Proveedores>);
}

/** Simula el ratón en (x, y) de la pantalla sobre una tarjeta que empieza en (100, 50). */
function moverRaton(tarjeta: Element, x: number, y: number) {
  tarjeta.getBoundingClientRect = () => ({ left: 100, top: 50 }) as DOMRect;
  fireEvent.pointerMove(tarjeta, { clientX: x, clientY: y });
}

describe("linterna del sitio", () => {
  it("en la portada, la placa de «Principios» y el panel de accesibilidad siguen al ratón como las demás tarjetas", () => {
    const { container } = renderizar(<Portada />);
    for (const selector of [".sitio-pasos li", ".sitio-principios", ".a11y-panel"]) {
      const tarjeta = container.querySelector<HTMLElement>(selector);
      expect(tarjeta, selector).not.toBeNull();
      moverRaton(tarjeta!, 130, 70);
      expect(tarjeta!.style.getPropertyValue("--mx"), selector).toBe("30px");
      expect(tarjeta!.style.getPropertyValue("--my"), selector).toBe("20px");
    }
  });

  it("en las demás páginas públicas (MarcoPublico) también: listas de documentación y panel de accesibilidad", () => {
    const { container } = renderizar(
      <MarcoPublico>
        <ul className="sitio-lista-paginas">
          <li>Guía</li>
        </ul>
      </MarcoPublico>,
    );
    const li = container.querySelector(".sitio-lista-paginas li") as HTMLElement;
    moverRaton(li, 110, 55);
    expect(li.style.getPropertyValue("--mx")).toBe("10px");
    const panel = container.querySelector(".a11y-panel") as HTMLElement;
    moverRaton(panel, 140, 90);
    expect(panel.style.getPropertyValue("--my")).toBe("40px");
  });

  it("la órbita de servicios lleva un destello en cada tarjeta y en el avatar, pintado con su propio degradado", () => {
    const { container } = renderizar(<Portada />);
    const orbita = container.querySelector("svg.portada-orbita")!;
    const degradado = orbita.querySelector("radialGradient")!;
    expect(degradado.id).not.toMatch(/:/); // un id con «:» rompería querySelector y url(#…)
    expect(orbita.querySelectorAll(".servicio .destello")).toHaveLength(5);
    expect(orbita.querySelector(".nucleo .destello")).not.toBeNull();
    for (const d of orbita.querySelectorAll(".destello")) {
      expect(d).toHaveAttribute("fill", `url(#${degradado.id})`);
      expect(d).toHaveAttribute("pointer-events", "none");
    }
  });
});
