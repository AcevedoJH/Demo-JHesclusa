"use client";

/**
 * Agrupa los «proveedores» globales (preferencias, avisos y fuente de datos) en un solo componente
 * de cliente, para que el diseño raíz (que se ejecuta en el servidor) los use fácilmente.
 */
import type { ReactNode } from "react";
import { ProveedorPreferencias } from "@/i18n/proveedor";
import { ProveedorAvisos } from "@/componentes/ui/Avisos";
import { ProveedorDatos } from "@/datos/fuente";

export function Proveedores({ children }: { children: ReactNode }) {
  return (
    <ProveedorPreferencias>
      <ProveedorAvisos>
        <ProveedorDatos>{children}</ProveedorDatos>
      </ProveedorAvisos>
    </ProveedorPreferencias>
  );
}
