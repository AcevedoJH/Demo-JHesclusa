// Test helper: choose an option in a "SelectorLista" (the custom dropdown of "Connect your agent").
import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/** Opens the dropdown by its label and clicks the option whose text starts with `texto`. */
export async function elegirOpcion(
  usuario: UserEvent,
  etiqueta: string | RegExp,
  texto: string | RegExp,
) {
  const boton = await screen.findByLabelText(etiqueta);
  await usuario.click(boton);
  const lista = await screen.findByRole("listbox");
  const opcion = within(lista).getByRole("option", {
    name:
      typeof texto === "string"
        ? new RegExp(`^${texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)
        : texto,
  });
  await usuario.click(opcion);
}
