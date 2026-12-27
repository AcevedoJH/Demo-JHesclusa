// Password help: the "?" unfolds the conditions below and marks them as you type.
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { Campo } from "@/componentes/ui/Campo";
import { AyudaClave } from "@/componentes/ui/AyudaClave";
import { cumplePoliticaClave, errorDeClave, evaluarClave } from "@/lib/validaciones";

function Formulario() {
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  return (
    <>
      <Campo
        etiqueta="Contraseña"
        type="password"
        value={clave}
        onChange={(e) => setClave(e.target.value)}
        ayuda={<AyudaClave clave={clave} />}
      />
      <Campo
        etiqueta="Repite"
        type="password"
        value={clave2}
        onChange={(e) => setClave2(e.target.value)}
      />
    </>
  );
}
const dibujar = () =>
  render(
    <Proveedores>
      <Formulario />
    </Proveedores>,
  );
const boton = () => screen.getByRole("button", { name: "Ver qué debe cumplir la contraseña" });

describe("evaluarClave", () => {
  it("obligatorio: 12 a 128, mayúscula, minúscula, número y símbolo", () => {
    expect(evaluarClave("corta")).toMatchObject({ largo: false, maximo: true });
    expect(evaluarClave("a".repeat(12)).largo).toBe(true);
    expect(evaluarClave("a".repeat(129)).maximo).toBe(false);
    expect(evaluarClave("Abcdefghijk1!")).toMatchObject({
      mayuscula: true,
      minuscula: true,
      numero: true,
      simbolo: true,
    });
    expect(evaluarClave("todominusculas")).toMatchObject({
      mayuscula: false,
      minuscula: true,
      numero: false,
      simbolo: false,
    });
  });

  it("cumplePoliticaClave exige todo lo obligatorio, número incluido", () => {
    expect(cumplePoliticaClave("Una-frase-larga-1")).toBe(true);
    expect(cumplePoliticaClave("Una-frase-larga")).toBe(false); // no number
    expect(cumplePoliticaClave("una-frase-larga-1")).toBe(false); // no uppercase
    expect(cumplePoliticaClave("UNA-FRASE-LARGA-1")).toBe(false); // no lowercase
    expect(cumplePoliticaClave("UnaFraseLarga123")).toBe(false); // no symbol
    expect(cumplePoliticaClave("Una-frase!")).toBe(false); // corta
    expect(cumplePoliticaClave("Aa-1" + "x".repeat(125))).toBe(false); // 129: demasiado larga
  });

  it("errorDeClave dice QUÉ falla si es una sola cosa, y el aviso general si son varias", () => {
    expect(errorDeClave("Una-frase-larga-1")).toBeNull();
    expect(errorDeClave("Una-frase-larga")).toBe("pwErrDigit");
    expect(errorDeClave("Una-frase-1")).toBe("pwErrShort");
    expect(errorDeClave("una-frase-larga-1")).toBe("pwErrUpper");
    expect(errorDeClave("UNA-FRASE-LARGA-1")).toBe("pwErrLower");
    expect(errorDeClave("UnaFraseLarga12")).toBe("pwErrSymbol");
    expect(errorDeClave("larga")).toBe("pwErrSeveral");
  });
});

describe("«?» de la contraseña", () => {
  it("empieza plegado, se despliega debajo y se vuelve a plegar", async () => {
    const usuario = userEvent.setup();
    dibujar();
    expect(screen.getByText(/Mínimo 12 caracteres/)).toBeInTheDocument();
    expect(boton()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Tu contraseña debe tener")).not.toBeInTheDocument();
    await usuario.click(boton());
    expect(boton()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Tu contraseña debe tener")).toBeInTheDocument();
    await usuario.click(boton());
    expect(screen.queryByText("Tu contraseña debe tener")).not.toBeInTheDocument();
  });

  it("al escribir marca cada condición con ✓ o – al momento", async () => {
    const usuario = userEvent.setup();
    dibujar();
    await usuario.click(boton());
    const fila = (texto: RegExp) =>
      screen.getByText(texto).closest('[role="listitem"]') as HTMLElement;
    // Nothing typed: everything pending.
    expect(within(fila(/Al menos 12 caracteres/)).getByText("–")).toBeInTheDocument();
    await usuario.type(screen.getByLabelText("Contraseña"), "corta1");
    expect(within(fila(/Al menos 12 caracteres/)).getByText("–")).toBeInTheDocument();
    expect(within(fila(/Al menos un número/)).getByText("✓")).toBeInTheDocument();
    expect(within(fila(/Al menos una minúscula/)).getByText("✓")).toBeInTheDocument();
    expect(within(fila(/Al menos una mayúscula/)).getByText("–")).toBeInTheDocument();
    expect(within(fila(/Al menos un símbolo/)).getByText("–")).toBeInTheDocument();
    await usuario.type(screen.getByLabelText("Contraseña"), "Larguisima-");
    expect(within(fila(/Al menos 12 caracteres/)).getByText("✓")).toBeInTheDocument();
    expect(within(fila(/Al menos una mayúscula/)).getByText("✓")).toBeInTheDocument();
    expect(within(fila(/Al menos un símbolo/)).getByText("✓")).toBeInTheDocument();
  });

  it("la lista es una sola y NO incluye el máximo ni «las dos coinciden» (van como cartel de error)", async () => {
    const usuario = userEvent.setup();
    dibujar();
    await usuario.click(boton());
    expect(screen.getByText(/Al menos un número/)).toBeInTheDocument();
    expect(screen.queryByText(/128/)).not.toBeInTheDocument();
    expect(screen.queryByText(/coinciden/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Recomendado/)).not.toBeInTheDocument();
  });
});
