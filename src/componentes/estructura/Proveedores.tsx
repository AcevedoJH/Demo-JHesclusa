"use client";

/**
 * Agrupa los «proveedores» globales (preferencias, avisos, fuente de datos y sesión) en un solo componente
 * de cliente, para que el diseño raíz (que se ejecuta en el servidor) los use fácilmente.
 */
import type { ReactNode } from "react";
import { ProveedorPreferencias } from "@/i18n/proveedor";
import { ProveedorAvisos } from "@/componentes/ui/Avisos";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { ProveedorSesion } from "@/datos/sesion";
import type { Usuario } from "@/datos/tipos";
import { ErroresGlobales } from "./ErroresGlobales";

export function Proveedores({
  children,
  fuente,
  usuarioInicial,
}: {
  children: ReactNode;
  /** Solo pruebas: persona que ya tiene la sesión abierta. */
  usuarioInicial?: Usuario;
  /** Fuente de datos a usar (las pruebas inyectan la suya; por defecto, la de esta compilación). */
  fuente?: FuenteDatos;
}) {
  return (
    <ProveedorPreferencias>
      <ProveedorAvisos>
        <ProveedorDatos fuente={fuente}>
          <ProveedorSesion usuarioInicial={usuarioInicial}>
            <ErroresGlobales />
            {children}
          </ProveedorSesion>
        </ProveedorDatos>
      </ProveedorAvisos>
    </ProveedorPreferencias>
  );
}
