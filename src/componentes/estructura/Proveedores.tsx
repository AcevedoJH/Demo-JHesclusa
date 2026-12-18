"use client";

/**
 * Groups the global "providers" (preferences, notices, data source and session) in a single client
 * component, so the root layout (which runs on the server) can use them easily.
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
  /** Tests only: person who already has the session open. */
  usuarioInicial?: Usuario;
  /** Data source to use (tests inject their own; by default, this build's). */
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
