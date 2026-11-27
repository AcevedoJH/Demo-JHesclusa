/** Diseño de las pantallas del panel: todas comparten el marco con barra lateral y exigen sesión. */
import type { ReactNode } from "react";
import { PanelLayout } from "@/componentes/estructura/PanelLayout";

export default function DisenoPanel({ children }: { children: ReactNode }) {
  return <PanelLayout>{children}</PanelLayout>;
}
