// Pruebas de la comprobación de direcciones de servidores externos y del «slug».
import { describe, expect, it } from "vitest";
import { dominioDe, esDominioInterno, slugDe, urlServidorPermitida } from "@/lib/urlServidor";

describe("dominioDe", () => {
  it("devuelve el dominio de una dirección HTTPS y vacío en cualquier otro caso", () => {
    expect(dominioDe("https://mcp.ejemplo.org/mcp")).toBe("mcp.ejemplo.org");
    expect(dominioDe("https://mcp.ejemplo.org:8443/x")).toBe("mcp.ejemplo.org:8443");
    expect(dominioDe("http://mcp.ejemplo.org")).toBe("");
    expect(dominioDe("https://usuario:clave@mcp.ejemplo.org")).toBe("");
    expect(dominioDe("no es una url")).toBe("");
  });
});

describe("esDominioInterno / urlServidorPermitida", () => {
  it("rechaza redes internas, IP literales y nombres sin punto", () => {
    for (const malo of [
      "localhost",
      "app.localhost",
      "nas.local",
      "db.internal",
      "192.168.1.10",
      "10.0.0.5",
      "[::1]",
      "servidor",
    ]) {
      expect(esDominioInterno(malo), malo).toBe(true);
    }
    expect(esDominioInterno("mcp.ejemplo.org")).toBe(false);
  });

  it("solo admite HTTPS a dominios públicos", () => {
    expect(urlServidorPermitida("https://mcp.ejemplo.org/mcp")).toBe(true);
    expect(urlServidorPermitida("https://localhost/mcp")).toBe(false);
    expect(urlServidorPermitida("https://192.168.1.10/mcp")).toBe(false);
    expect(urlServidorPermitida("http://mcp.ejemplo.org")).toBe(false);
  });
});

describe("slugDe", () => {
  it("quita acentos y signos y usa guiones", () => {
    expect(slugDe("Mi Servidor Genérico!")).toBe("mi-servidor-generico");
    expect(slugDe("   ")).toBe("servidor");
  });
});
