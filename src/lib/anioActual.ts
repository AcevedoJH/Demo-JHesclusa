/**
 * TODAY's year according to the visitor's clock, for the copyright notice. It is computed in the browser because the
 * pages are generated at build time: computed on the server it would stay at the year of the last deployment.
 * Without JavaScript (and on first paint) the year of first publication is shown.
 */
import { useSyncExternalStore } from "react";

const FIRST_YEAR = 2026;
const noChanges = () => () => undefined;

export const useAnioActual = (): number =>
  useSyncExternalStore(
    noChanges,
    () => new Date().getFullYear(),
    () => FIRST_YEAR,
  );
