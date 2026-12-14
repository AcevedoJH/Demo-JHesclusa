// Pruebas de las conversiones de fecha en Europe/Madrid (incluido el cambio de hora).
import { afterEach, describe, expect, it } from "vitest";
import {
  diasDesde,
  fijarPreferenciasHora,
  suscribirHora,
  versionHora,
  zonaActual,
  formatearFechaHora,
  horaEnZona,
  inputLocalAIso,
  isoAInputLocal,
} from "@/lib/zonaHoraria";

describe("isoAInputLocal / inputLocalAIso", () => {
  it("en invierno Madrid va una hora por delante de UTC", () => {
    expect(isoAInputLocal("2026-12-01T17:30:00.000Z")).toBe("2026-12-01T18:30");
    expect(inputLocalAIso("2026-12-01T18:30")).toBe("2026-12-01T17:30:00.000Z");
  });

  it("en verano va dos horas por delante", () => {
    expect(isoAInputLocal("2026-07-01T16:30:00.000Z")).toBe("2026-07-01T18:30");
    expect(inputLocalAIso("2026-07-01T18:30")).toBe("2026-07-01T16:30:00.000Z");
  });

  it("respeta el cambio de hora de primavera (29 de marzo de 2026)", () => {
    // A las 03:30 ya rige la hora de verano (UTC+2).
    expect(inputLocalAIso("2026-03-29T03:30")).toBe("2026-03-29T01:30:00.000Z");
  });

  it("ida y vuelta: lo que se convierte se recupera igual", () => {
    for (const valor of ["2026-01-15T09:05", "2026-06-30T23:59", "2026-10-25T12:00"]) {
      const iso = inputLocalAIso(valor);
      expect(iso).not.toBeNull();
      expect(isoAInputLocal(iso as string)).toBe(valor);
    }
  });

  it("devuelve null si el texto no es una fecha válida o no existe", () => {
    expect(inputLocalAIso("")).toBeNull();
    expect(inputLocalAIso("2026-02-31T10:00")).toBeNull();
    expect(inputLocalAIso("basura")).toBeNull();
    expect(isoAInputLocal("no-es-fecha")).toBe("");
  });
});

describe("horaEnZona y diasDesde", () => {
  it("da la hora de Madrid", () => {
    expect(horaEnZona("2026-12-01T17:30:00.000Z")).toBe("18:30");
  });

  it("cuenta días de calendario en Madrid (hoy = 0, ayer = 1)", () => {
    const ahora = new Date("2026-11-27T10:00:00.000Z");
    expect(diasDesde("2026-11-27T08:00:00.000Z", ahora)).toBe(0);
    expect(diasDesde("2026-11-26T20:00:00.000Z", ahora)).toBe(1);
    expect(diasDesde("2026-11-24T10:00:00.000Z", ahora)).toBe(3);
    // 23:30 UTC del día 26 ya es el día 27 en Madrid (UTC+1): cuenta como hoy.
    expect(diasDesde("2026-11-26T23:30:00.000Z", ahora)).toBe(0);
  });
});

describe("formatearFechaHora", () => {
  it("usa la zona de Madrid y el idioma pedido", () => {
    expect(formatearFechaHora("2026-12-01T17:30:00.000Z", "es")).toContain("18:30");
    expect(formatearFechaHora("2026-12-01T17:30:00.000Z", "en")).toContain("18:30");
  });
});

describe("zona y formato elegidos por la persona", () => {
  afterEach(() => fijarPreferenciasHora("Europe/Madrid", "auto"));

  it("cambiar la zona cambia lo que se escribe; con otra zona explícita manda esa", () => {
    const iso = "2026-12-15T18:30:00Z"; // Madrid UTC+1, México UTC−6
    expect(horaEnZona(iso)).toBe("19:30");
    fijarPreferenciasHora("America/Mexico_City", "auto");
    expect(zonaActual()).toBe("America/Mexico_City");
    expect(horaEnZona(iso)).toBe("12:30");
    expect(isoAInputLocal(iso)).toBe("2026-12-15T12:30");
    expect(inputLocalAIso("2026-12-15T12:30")).toBe(iso.replace(":00Z", ":00.000Z"));
    expect(horaEnZona(iso, "Europe/Madrid")).toBe("19:30");
  });

  it("formato 12 h: «7:30 PM»; 24 h y automático: «19:30»; avisa a quien escucha solo si algo cambia", () => {
    const iso = "2026-12-15T18:30:00Z";
    let avisos = 0;
    const baja = suscribirHora(() => (avisos += 1));
    const v0 = versionHora();
    fijarPreferenciasHora("Europe/Madrid", "12h");
    expect(horaEnZona(iso)).toMatch(/^7:30\s?PM$/i);
    expect(formatearFechaHora(iso, "en")).toMatch(/7:30\s?PM/i);
    fijarPreferenciasHora("Europe/Madrid", "12h"); // igual: sin aviso
    fijarPreferenciasHora("Europe/Madrid", "24h");
    expect(horaEnZona(iso)).toBe("19:30");
    expect(formatearFechaHora(iso, "es")).toContain("19:30");
    expect(avisos).toBe(2);
    expect(versionHora()).toBe(v0 + 2);
    baja();
  });
});
