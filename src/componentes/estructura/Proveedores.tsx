"use client";

/**
 * Agrupa los «proveedores» globales (preferencias, avisos, fuente de datos y sesión) en un solo componente
 * de cliente, para que el diseño raíz (que se ejecuta en el servidor) los use fácilmente.
 */
import type { ReactNode } from "react";
import { ProveedorPreferencias } from "@/i18n/proveedor";
import { ProveedorAvisos } from "@/componentes/ui/Avisos";
import { ProveedorDatos } from "@/datos/fuente";
import { ProveedorSesion } from "@/datos/sesion";

export function Proveedores({ children }: { children: ReactNode }) {
  return (
    <ProveedorPreferencias>
      <ProveedorAvisos>
        <ProveedorDatos>
          <ProveedorSesion>{children}</ProveedorSesion>
        </ProveedorDatos>
      </ProveedorAvisos>
    </ProveedorPreferencias>
  );
}
