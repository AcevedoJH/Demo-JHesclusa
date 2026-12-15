/**
 * Campo de fecha y hora con botón «Aceptar» (✓).
 *
 * POR QUÉ: el calendario desplegable del navegador (`datetime-local`) es del propio navegador: no se puede
 * añadir un botón dentro ni detectar el doble clic en un día, y solo se cierra pulsando fuera. El botón
 * «Aceptar» de al lado quita el foco del campo, que es lo que cierra el desplegable y deja la fecha elegida.
 * También se cierra con Intro, que ya hace el navegador.
 */
"use client";

import { useRef, type ComponentProps } from "react";
import { useTexto } from "@/i18n/proveedor";
import { Boton } from "./Boton";
import { Campo } from "./Campo";

export function CampoFechaHora(props: Omit<ComponentProps<typeof Campo>, "type">) {
  const t = useTexto();
  const caja = useRef<HTMLDivElement>(null);

  // Cierra el calendario: quitar el foco al input confirma lo elegido (el valor ya está en el estado).
  function aceptar() {
    caja.current?.querySelector("input")?.blur();
  }

  return (
    <div ref={caja} className="campo-fecha-hora" style={{ maxWidth: 360 }}>
      <Campo {...props} type="datetime-local" />
      {!props.disabled && (
        <Boton pequeno type="button" onClick={aceptar} aria-label={t("dateAccept")}>
          ✓ {t("dateAccept")}
        </Boton>
      )}
    </div>
  );
}
