// Tests of the "Invitations" screen (with the sample data source, without pauses).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Invitaciones } from "@/componentes/administracion/Invitaciones";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { TITULAR_PRUEBA } from "./usuariosPrueba";

function renderizar() {
  return render(
    <Proveedores usuarioInicial={TITULAR_PRUEBA}>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <Invitaciones />
      </ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => localStorage.clear());

/** Opens the invite window. */
async function abrirInvitar(usuario: ReturnType<typeof userEvent.setup>) {
  renderizar();
  await usuario.click(await screen.findByRole("button", { name: "+ Invitar" }));
  return screen.findByRole("dialog", { name: "Invitar a una persona" });
}

describe("Invitaciones: lista", () => {
  it("muestra las invitaciones con su estado, los envíos y los topes de la beta", async () => {
    renderizar();
    expect(await screen.findByText("ana@ejemplo.com")).toBeInTheDocument();
    expect(screen.getByText("Pendiente")).toBeInTheDocument();
    expect(screen.getByText("Usada")).toBeInTheDocument();
    expect(screen.getByText("Caducada")).toBeInTheDocument();
    expect(
      screen.getByText("Usuarios activos: 2 de 20 · Invitaciones pendientes: 1 de 10"),
    ).toBeInTheDocument();
    // Only the pending one has actions.
    expect(screen.getAllByRole("button", { name: /Reenviar enlace:/ })).toHaveLength(1);
  });
});

describe("Invitaciones: invitar", () => {
  it("la caducidad ofrece todos los días del 1 al 7 (7 por defecto)", async () => {
    const usuario = userEvent.setup();
    const modal = await abrirInvitar(usuario);
    const selector = within(modal).getByLabelText("Caduca") as HTMLSelectElement;
    expect(
      within(selector)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    expect(selector.value).toBe("7");
  });

  it("crear una invitación: muestra el código UNA vez y la lista se actualiza", async () => {
    const usuario = userEvent.setup();
    const modal = await abrirInvitar(usuario);
    await usuario.type(within(modal).getByLabelText("Correo electrónico"), "nueva@ejemplo.com");
    await usuario.selectOptions(within(modal).getByLabelText("Caduca"), "3");
    await usuario.click(within(modal).getByRole("button", { name: "Crear y enviar enlace" }));
    const codigo = await screen.findByTestId("codigo-invitacion");
    expect(codigo.textContent).toMatch(/^JAH-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(screen.getByText(/Solo se muestra ahora/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Hecho" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("nueva@ejemplo.com")).toBeInTheDocument();
    expect(screen.getByText(/Invitaciones pendientes: 2 de 10/)).toBeInTheDocument();
    // The code is no longer shown anywhere again.
    expect(screen.queryByText(codigo.textContent ?? "—")).not.toBeInTheDocument();
  });

  it("copiar el código lo envía al portapapeles", async () => {
    const usuario = userEvent.setup();
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: escribir },
      configurable: true,
    });
    const modal = await abrirInvitar(usuario);
    await usuario.type(within(modal).getByLabelText("Correo electrónico"), "x@ejemplo.com");
    await usuario.click(within(modal).getByRole("button", { name: "Crear y enviar enlace" }));
    const codigo = (await screen.findByTestId("codigo-invitacion")).textContent;
    await usuario.click(screen.getByRole("button", { name: "Copiar código" }));
    expect(escribir).toHaveBeenCalledWith(codigo);
    expect(await screen.findByText("Código copiado")).toBeInTheDocument();
  });

  it("un correo inválido se avisa y no se crea nada", async () => {
    const usuario = userEvent.setup();
    const modal = await abrirInvitar(usuario);
    await usuario.type(within(modal).getByLabelText("Correo electrónico"), "no-es-un-correo");
    await usuario.click(within(modal).getByRole("button", { name: "Crear y enviar enlace" }));
    expect(await within(modal).findByRole("alert")).toHaveTextContent("Escribe un correo válido");
    expect(screen.queryByTestId("codigo-invitacion")).not.toBeInTheDocument();
  });

  it("invitar como administrador: permisos y fecha de caducidad del permiso; sin ningún permiso no se crea", async () => {
    const usuario = userEvent.setup();
    const modal = await abrirInvitar(usuario);
    await usuario.type(within(modal).getByLabelText("Correo electrónico"), "ayuda@ejemplo.com");
    expect(within(modal).queryByText("Permisos de administrador")).not.toBeInTheDocument();
    await usuario.click(within(modal).getByRole("radio", { name: /Administrador/ }));
    expect(within(modal).getByText(/activar la verificación en dos pasos/)).toBeInTheDocument();
    // By default only "invite": we remove it and it cannot be created.
    await usuario.click(within(modal).getByRole("checkbox", { name: "Puede invitar a gente" }));
    await usuario.click(within(modal).getByRole("button", { name: "Crear y enviar enlace" }));
    expect(await within(modal).findByRole("alert")).toHaveTextContent("Marca al menos un permiso");
    await usuario.click(
      within(modal).getByRole("checkbox", { name: "Puede revisar la moderación" }),
    );
    await usuario.selectOptions(within(modal).getByLabelText("El permiso caduca en:"), "1 mes");
    await usuario.click(within(modal).getByRole("button", { name: "Crear y enviar enlace" }));
    await screen.findByTestId("codigo-invitacion");
    await usuario.click(screen.getByRole("button", { name: "Hecho" }));
    expect(
      screen.getByText(/Administrador \(Moderación \(gestionar\) · hasta .+\)/),
    ).toBeInTheDocument();
  });

  it("al llegar a 10 pendientes, «+ Invitar» avisa del máximo", async () => {
    const usuario = userEvent.setup();
    renderizar();
    for (let n = 0; n < 9; n++) {
      await usuario.click(await screen.findByRole("button", { name: "+ Invitar" }));
      const modal = await screen.findByRole("dialog", { name: "Invitar a una persona" });
      await usuario.type(within(modal).getByLabelText("Correo electrónico"), `p${n}@ejemplo.com`);
      await usuario.click(within(modal).getByRole("button", { name: "Crear y enviar enlace" }));
      await screen.findByTestId("codigo-invitacion");
      await usuario.click(screen.getByRole("button", { name: "Hecho" }));
    }
    await waitFor(() =>
      expect(screen.getByText(/Invitaciones pendientes: 10 de 10/)).toBeInTheDocument(),
    );
    await usuario.click(screen.getByRole("button", { name: "+ Invitar" }));
    expect(
      await screen.findByText("Has llegado al máximo de invitaciones pendientes"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("Invitaciones: acciones sobre una pendiente", () => {
  it("reenviar cuenta los envíos y al tercero ya no deja más", async () => {
    const usuario = userEvent.setup();
    renderizar();
    const boton = () => screen.getByRole("button", { name: "Reenviar enlace: ana@ejemplo.com" });
    await usuario.click(
      await screen.findByRole("button", { name: "Reenviar enlace: ana@ejemplo.com" }),
    );
    expect(await screen.findByText(/^Enlace reenviado/)).toBeInTheDocument();
    const fila = () => screen.getByRole("row", { name: /ana@ejemplo.com/ });
    await waitFor(() => expect(within(fila()).getByText("2/3")).toBeInTheDocument());
    await usuario.click(boton());
    await waitFor(() => expect(within(fila()).getByText("3/3")).toBeInTheDocument());
    await usuario.click(boton());
    expect(
      await screen.findByText("Esta invitación ya se envió 3 veces: es el máximo."),
    ).toBeInTheDocument();
  });

  it("regenerar muestra un código nuevo y revocar la deja revocada sin acciones", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(
      await screen.findByRole("button", { name: "Regenerar código: ana@ejemplo.com" }),
    );
    expect((await screen.findByTestId("codigo-invitacion")).textContent).toMatch(/^JAH-/);
    expect(screen.getByText(/Código nuevo generado; el anterior ya no vale/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Hecho" }));
    await usuario.click(screen.getByRole("button", { name: "Revocar: ana@ejemplo.com" }));
    // Second confirmation: it must be confirmed in the window.
    const ventana = await screen.findByRole("dialog", { name: "Revocar invitación" });
    await usuario.click(within(ventana).getByRole("button", { name: "Revocar" }));
    expect(await screen.findByText("Invitación revocada")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Revocada")).toBeInTheDocument());
    // Revoked: there is no resend, regenerate or revoke any more; only "Delete".
    for (const accion of ["Reenviar", "Regenerar código", "Revocar"]) {
      expect(
        screen.queryByRole("button", { name: `${accion}: ana@ejemplo.com` }),
      ).not.toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "Borrar: ana@ejemplo.com" })).toBeInTheDocument();
  });

  it("una revocada se puede borrar del todo: pide confirmación (sin casilla) y desaparece de la lista", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Revocar: ana@ejemplo.com" }));
    const revocar = await screen.findByRole("dialog", { name: "Revocar invitación" });
    await usuario.click(within(revocar).getByRole("button", { name: "Revocar" }));
    await usuario.click(await screen.findByRole("button", { name: "Borrar: ana@ejemplo.com" }));
    const ventana = await screen.findByRole("dialog", { name: "Borrar invitación" });
    // Deleting cannot be undone: it does not offer "Do not show this window again".
    expect(within(ventana).queryByRole("checkbox")).not.toBeInTheDocument();
    await usuario.click(within(ventana).getByRole("button", { name: "Borrar" }));
    expect(await screen.findByText("Invitación borrada")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("ana@ejemplo.com")).not.toBeInTheDocument());
  });

  it("una usada también se puede borrar (la cuenta creada no depende de ella)", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Borrar: luis@ejemplo.com" }));
    const ventana = await screen.findByRole("dialog", { name: "Borrar invitación" });
    await usuario.click(within(ventana).getByRole("button", { name: "Borrar" }));
    expect(await screen.findByText("Invitación borrada")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("luis@ejemplo.com")).not.toBeInTheDocument());
  });

  it("una pendiente no tiene botón «Borrar» (primero se revoca)", async () => {
    renderizar();
    await screen.findByRole("button", { name: "Revocar: ana@ejemplo.com" });
    expect(
      screen.queryByRole("button", { name: "Borrar: ana@ejemplo.com" }),
    ).not.toBeInTheDocument();
  });
});

describe("Invitaciones: sin servicio de correo conectado", () => {
  it("crear: además del código se da el enlace, para entregarlo a mano", async () => {
    const fuente = crearFuenteDatosMock(0);
    const original = fuente.invitaciones.crear.bind(fuente.invitaciones);
    fuente.invitaciones.crear = async (s) => ({
      ...(await original(s)),
      enlace: "https://panel.ejemplo/register?i=TOKEN-DE-PRUEBA",
    });
    const usuario = userEvent.setup();
    render(
      <Proveedores>
        <ProveedorDatos fuente={fuente}>
          <Invitaciones />
        </ProveedorDatos>
      </Proveedores>,
    );
    await usuario.click(await screen.findByRole("button", { name: "+ Invitar" }));
    const modal = await screen.findByRole("dialog", { name: "Invitar a una persona" });
    await usuario.type(within(modal).getByLabelText("Correo electrónico"), "nueva@ejemplo.com");
    await usuario.click(within(modal).getByRole("button", { name: "Crear y enviar enlace" }));
    expect((await screen.findByTestId("codigo-invitacion")).textContent).toMatch(/^JAH-/);
    expect(screen.getByTestId("enlace-invitacion").textContent).toBe(
      "https://panel.ejemplo/register?i=TOKEN-DE-PRUEBA",
    );
    expect(screen.getByText(/Invitación creada\. El correo no se pudo enviar/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar enlace" })).toBeInTheDocument();
  });

  it("reenviar: si no se entregó, se muestra el enlace nuevo (sin código)", async () => {
    const fuente = crearFuenteDatosMock(0);
    const original = fuente.invitaciones.reenviar.bind(fuente.invitaciones);
    fuente.invitaciones.reenviar = async (id) => ({
      ...(await original(id)),
      enlace: "https://panel.ejemplo/register?i=REENVIO",
    });
    const usuario = userEvent.setup();
    render(
      <Proveedores>
        <ProveedorDatos fuente={fuente}>
          <Invitaciones />
        </ProveedorDatos>
      </Proveedores>,
    );
    await usuario.click(await screen.findByRole("button", { name: /Reenviar enlace:/ }));
    expect((await screen.findByTestId("enlace-invitacion")).textContent).toContain("REENVIO");
    expect(screen.queryByTestId("codigo-invitacion")).not.toBeInTheDocument();
  });
});

describe("Invitaciones: correo bloqueado (BE-16 bis)", () => {
  const CREAR = "Crear y enviar enlace";

  it("solo si el correo está bloqueado aparece el aviso con el botón; al cambiar el correo desaparece", async () => {
    const usuario = userEvent.setup();
    const modal = await abrirInvitar(usuario);
    const correo = within(modal).getByLabelText("Correo electrónico");
    await usuario.type(correo, "bloqueado@ejemplo.com");
    await usuario.click(within(modal).getByRole("button", { name: CREAR }));
    expect(
      await within(modal).findByText(/se borró el .* por «Estafa \/ phishing»/),
    ).toBeInTheDocument();
    expect(
      within(modal).getByRole("button", { name: "Levantar el bloqueo y volver a invitar" }),
    ).toBeInTheDocument();
    // Another email: the notice was for the previous one, so it goes away.
    await usuario.clear(correo);
    await usuario.type(correo, "libre@ejemplo.com");
    expect(
      within(modal).queryByRole("button", { name: "Levantar el bloqueo y volver a invitar" }),
    ).not.toBeInTheDocument();
    // And an email that is not blocked is invited without ever seeing the button.
    await usuario.click(within(modal).getByRole("button", { name: CREAR }));
    expect(await screen.findByTestId("codigo-invitacion")).toBeInTheDocument();
  });

  it("levantar: pide motivo, casilla y contraseña; con todo, levanta el bloqueo e invita en un paso", async () => {
    const usuario = userEvent.setup();
    const modal = await abrirInvitar(usuario);
    await usuario.type(within(modal).getByLabelText("Correo electrónico"), "bloqueado@ejemplo.com");
    await usuario.click(within(modal).getByRole("button", { name: CREAR }));
    await usuario.click(
      await within(modal).findByRole("button", { name: "Levantar el bloqueo y volver a invitar" }),
    );
    const confirmar = within(modal).getByRole("button", { name: "Levantar el bloqueo e invitar" });
    await usuario.click(confirmar);
    expect(await within(modal).findByRole("alert")).toHaveTextContent("al menos 10 caracteres");
    await usuario.type(within(modal).getByLabelText(/^Motivo/), "Era una cuenta de prueba mía");
    await usuario.click(confirmar);
    expect(within(modal).getByRole("alert")).toHaveTextContent("Marca la casilla");
    await usuario.click(within(modal).getByLabelText(/bajo mi responsabilidad/));
    await usuario.type(
      within(modal).getByLabelText("Tu contraseña", { exact: true }),
      "incorrecta",
    );
    await usuario.click(confirmar);
    expect(await within(modal).findByRole("alert")).toHaveTextContent(
      "La contraseña no es correcta",
    );
    const clave = within(modal).getByLabelText("Tu contraseña", { exact: true });
    await usuario.clear(clave);
    await usuario.type(clave, "buena");
    await usuario.click(confirmar);
    expect(await screen.findByTestId("codigo-invitacion")).toBeInTheDocument();
  });
});
