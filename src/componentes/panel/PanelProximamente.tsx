"use client";

/** Pantalla provisional de las secciones del panel que se construyen en fases posteriores (doc 25). */
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useTexto } from "@/i18n/proveedor";

export function PanelProximamente({ fase }: { fase: string }) {
  const t = useTexto();
  return (
    <Tarjeta relleno>
      <p className="muted" style={{ margin: 0 }}>
        {t("panelSoon", { fase })}
      </p>
    </Tarjeta>
  );
}
