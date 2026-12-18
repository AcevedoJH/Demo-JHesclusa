// Common test setup: adds checks such as toBeInTheDocument().
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// After each test, whatever was painted and the local storage are cleaned,
// so tests do not affect each other.
// (Server tests use `@vitest-environment node`: there is no browser to clean there.)
afterEach(() => {
  if (typeof document === "undefined") return;
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});
