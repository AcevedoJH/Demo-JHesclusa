/**
 * Calculations of the home page's scroll effects on mobile (lib/apilado.ts): pinned roadmap and "What it
 * includes" stack. Maths only: the drawing in the browser is covered by the e2e in `portada.spec.ts`.
 */
import { describe, expect, it } from "vitest";
import {
  anguloPila,
  avancePunto,
  desvioPila,
  HOJA,
  lim,
  lineaTiempoHoja,
  PILA,
  pausaHoja,
  posicionHoja,
  posicionPila,
  totalPila,
} from "@/lib/apilado";

describe("lim", () => {
  it("limita al intervalo", () => {
    expect(lim(-3)).toBe(0);
    expect(lim(7)).toBe(1);
    expect(lim(0.4)).toBe(0.4);
    expect(lim(9, 2, 5)).toBe(5);
  });
});

describe("hoja de ruta: línea de tiempo", () => {
  const puntos = [4, 2, 3];
  const { ini, total } = lineaTiempoHoja(puntos);

  it("cada tarjeta empieza donde acaba la anterior (pausa + movimiento)", () => {
    expect(ini[0]).toBe(0);
    expect(ini[1]).toBeCloseTo(pausaHoja(4) + HOJA.MOVER, 10);
    expect(ini[2]).toBeCloseTo(ini[1] + pausaHoja(2) + HOJA.MOVER, 10);
  });

  it("la última no tiene movimiento detrás: el total acaba con su pausa", () => {
    expect(total).toBeCloseTo(ini[2] + pausaHoja(3), 10);
  });

  it("más puntos, más pausa", () => {
    expect(pausaHoja(8)).toBeGreaterThan(pausaHoja(2));
    expect(pausaHoja(3) - pausaHoja(2)).toBeCloseTo(HOJA.POR_PUNTO, 10);
  });

  it("al principio está la tarjeta 0 sin leer", () => {
    expect(posicionHoja(0, puntos, ini)).toEqual({ p: 0, lee: 0 });
  });

  it("durante la pausa la tarjeta no se mueve y su lectura avanza hasta 1 antes de la espera final", () => {
    const lectura = pausaHoja(4) - HOJA.ESPERA;
    expect(posicionHoja(lectura / 2, puntos, ini)).toEqual({ p: 0, lee: 0.5 });
    expect(posicionHoja(lectura, puntos, ini)).toEqual({ p: 0, lee: 1 });
    // in the final wait it stays still and complete (the pause the owner asked for)
    expect(posicionHoja(lectura + HOJA.ESPERA / 2, puntos, ini)).toEqual({ p: 0, lee: 1 });
  });

  it("durante el movimiento p pasa de 0 a 1 con la lectura completa", () => {
    const fin = pausaHoja(4);
    const m = posicionHoja(fin + HOJA.MOVER / 2, puntos, ini);
    expect(m.p).toBeCloseTo(0.5, 10);
    expect(m.lee).toBe(1);
  });

  it("al llegar a la última se queda en ella aunque se siga recorriendo", () => {
    expect(posicionHoja(total, puntos, ini).p).toBe(2);
    expect(posicionHoja(total + 5, puntos, ini)).toEqual({ p: 2, lee: 1 });
  });

  it("p nunca baja al aumentar el scroll (el scroll inverso deshace el efecto)", () => {
    // p never decreases as s increases
    let antes = -1;
    for (let s = 0; s <= total; s += 0.05) {
      const { p } = posicionHoja(s, puntos, ini);
      expect(p).toBeGreaterThanOrEqual(antes);
      antes = p;
    }
  });
});

describe("hoja de ruta: aparición de los puntos", () => {
  it("con avance 0 no se ve ninguno y con 1 se ven todos", () => {
    for (let j = 0; j < 4; j++) {
      expect(avancePunto(0, 4, j)).toBe(0);
      expect(avancePunto(1, 4, j)).toBe(1);
    }
  });

  it("aparecen de uno en uno, en orden", () => {
    const a = 0.4; // halfway: the first ones already, the last ones not yet
    expect(avancePunto(a, 4, 0)).toBeGreaterThan(avancePunto(a, 4, 1));
    expect(avancePunto(a, 4, 1)).toBeGreaterThan(avancePunto(a, 4, 2));
    expect(avancePunto(a, 4, 3)).toBe(0);
  });
});

describe("pila de «Qué incluye»", () => {
  const N = 6;

  it("el total es la espera inicial más (N-1) tarjetas que llegan y descansan", () => {
    expect(totalPila(N)).toBeCloseTo(PILA.ESPERA + (N - 1) * (PILA.ENTRA + PILA.ESPERA), 10);
    expect(totalPila(1)).toBeCloseTo(PILA.ESPERA, 10);
    expect(totalPila(0)).toBeCloseTo(PILA.ESPERA, 10);
  });

  it("la primera ya está posada al llegar y la última se queda al final", () => {
    expect(posicionPila(0, N)).toBe(0);
    expect(posicionPila(PILA.ESPERA, N)).toBe(0);
    expect(posicionPila(totalPila(N), N)).toBe(N - 1);
    expect(posicionPila(totalPila(N) + 3, N)).toBe(N - 1);
  });

  it("cada tarjeta llega en ENTRA y descansa ESPERA", () => {
    const x0 = PILA.ESPERA;
    expect(posicionPila(x0 + PILA.ENTRA / 2, N)).toBeCloseTo(0.5, 10);
    expect(posicionPila(x0 + PILA.ENTRA, N)).toBeCloseTo(1, 10);
    expect(posicionPila(x0 + PILA.ENTRA + PILA.ESPERA / 2, N)).toBeCloseTo(1, 10); // resting
    expect(posicionPila(x0 + PILA.ENTRA + PILA.ESPERA + PILA.ENTRA / 2, N)).toBeCloseTo(1.5, 10);
  });

  it("p no baja al aumentar el scroll", () => {
    let antes = -1;
    for (let s = 0; s <= totalPila(N); s += 0.03) {
      const p = posicionPila(s, N);
      expect(p).toBeGreaterThanOrEqual(antes);
      antes = p;
    }
  });

  it("los ángulos alternan de signo y están entre 1,8° y 3,8°", () => {
    for (let i = 0; i < 12; i++) {
      const a = anguloPila(i);
      expect(Math.abs(a)).toBeGreaterThanOrEqual(1.8);
      expect(Math.abs(a)).toBeLessThanOrEqual(3.8);
      expect(Math.sign(a)).toBe(i % 2 ? 1 : -1);
      expect(Math.abs(desvioPila(i))).toBeLessThanOrEqual(9);
    }
  });

  it("dos tarjetas seguidas nunca llevan el mismo ángulo (para que asomen las puntas)", () => {
    for (let i = 0; i < 11; i++) expect(anguloPila(i)).not.toBe(anguloPila(i + 1));
  });
});
