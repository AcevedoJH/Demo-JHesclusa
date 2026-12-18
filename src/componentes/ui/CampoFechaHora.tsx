/**
 * Date and time field with an "Accept" button (✓).
 *
 * WHY: the browser's dropdown calendar (`datetime-local`) belongs to the browser itself: a button cannot be
 * added inside it nor a double click on a day detected, and it only closes by clicking outside. The "Accept"
 * button beside it removes focus from the field, which is what closes the dropdown and leaves the chosen date.
 * It also closes with Enter, which the browser already does.
 */
"use client";

import { useRef, type ComponentProps } from "react";
import { useTexto } from "@/i18n/proveedor";
import { Boton } from "./Boton";
import { Campo } from "./Campo";

export function CampoFechaHora(props: Omit<ComponentProps<typeof Campo>, "type">) {
  const t = useTexto();
  const caja = useRef<HTMLDivElement>(null);

  // Closes the calendar: removing focus from the input confirms the choice (the value is already in the state).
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
