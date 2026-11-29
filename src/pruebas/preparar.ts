// Preparación común de las pruebas: añade comprobaciones como toBeInTheDocument().
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Tras cada prueba se limpia lo que se haya pintado y el almacenamiento local,
// para que unas pruebas no afecten a otras.
// (Las pruebas del servidor usan `@vitest-environment node`: ahí no hay navegador que limpiar.)
afterEach(() => {
  if (typeof document === "undefined") return;
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});
