import { describe, expect, it } from "vitest";
import { iniciales } from "@/lib/iniciales";

describe("iniciales del avatar", () => {
  it("hasta dos letras, en mayúscula", () => {
    expect(iniciales("Ana López")).toBe("AL");
    expect(iniciales("  javier ")).toBe("J");
    expect(iniciales("maría del mar")).toBe("MD");
  });
  it("no parte letras de dos unidades y sin nombre da «?»", () => {
    expect(iniciales("😀 Sol")).toBe("😀S");
    expect(iniciales("   ")).toBe("?");
  });
});
