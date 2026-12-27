// Tests of "Settings → My account" and "Settings → Privacy and data" (with the sample data source, without pauses).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Cuenta } from "@/componentes/cuenta/Cuenta";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { ProveedorSesion } from "@/datos/sesion";
import { crearFuenteDatosMock } from "@/datos/mock";

const descargas: { nombre: string; contenido: unknown }[] = [];
vi.mock("@/lib/descargar", () => ({
  descargarJson: (nombre: string, contenido: unknown) => descargas.push({ nombre, contenido }),
  descargarCsv: (nombre: string, contenido: unknown) => descargas.push({ nombre, contenido }),
}));

const personas = {
  normal: { correo: "yo@ejemplo.com", nombre: "Usuario", rol: "user", permisos: [] },
  titular: {
    correo: "titular@ejemplo.com",
    nombre: "Titular",
    rol: "owner",
    permisos: ["invitations", "moderation"],
  },
};

function renderizar(
  persona: keyof typeof personas = "normal",
  seccion: "cuenta" | "privacidad" = "cuenta",
  fuenteDada?: ReturnType<typeof crearFuenteDatosMock>,
) {
  sessionStorage.setItem("jah-sesion-demo", JSON.stringify(personas[persona]));
  // The sample source reads the session on creation: it is created AFTER saving it.
  const fuente = fuenteDada ?? crearFuenteDatosMock(0);
  return render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorSesion>
          <Cuenta seccion={seccion} />
        </ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  descargas.length = 0;
});

describe("Mi cuenta: perfil y seguridad", () => {
  it("perfil: se ve compacto, «Editar» abre la edición y guarda nombre, nombre completo (con declaración) y avatar", async () => {
    renderizar();
    const tarjeta = await screen.findByTestId("tarjeta-perfil");
    expect(within(tarjeta).getByText("Usuario")).toBeInTheDocument();
    expect(within(tarjeta).getByText("Sin indicar todavía")).toBeInTheDocument();
    await userEvent.click(within(tarjeta).getByRole("button", { name: "Editar" }));
    const usuario = within(tarjeta).getByLabelText("Nombre de usuario");
    await userEvent.clear(usuario);
    await userEvent.type(usuario, "ana");
    const completo = within(tarjeta).getByLabelText("Nombre completo");
    await userEvent.type(completo, "Ana López García");
    const guardar = within(tarjeta).getByRole("button", { name: "Guardar cambios" });
    // Declaring that the name is true is missing: the button responds and points out what is missing.
    await userEvent.click(guardar);
    expect(await within(tarjeta).findByText(/Marca la declaración/)).toBeInTheDocument();
    expect(within(tarjeta).getByText(/Faltan datos obligatorios/)).toBeInTheDocument();
    await userEvent.click(
      within(tarjeta).getByLabelText(/Declaro que este nombre completo es verdadero/),
    );
    await userEvent.click(within(tarjeta).getByRole("radio", { name: "Tonos cálidos 1" }));
    // "In use" follows what is being pressed (a drawing, not the initials).
    expect(within(within(tarjeta).getByTestId("avatar-en-uso")).queryByText("AL")).toBeNull();
    expect(within(tarjeta).getByTestId("avatar-en-uso").querySelector("svg")).not.toBeNull();
    await userEvent.click(guardar);
    expect(await screen.findByText("Perfil guardado.")).toBeInTheDocument();
    expect(within(tarjeta).getByText("Ana López García")).toBeInTheDocument();
    const guardada = JSON.parse(sessionStorage.getItem("jah-sesion-demo")!);
    expect(guardada).toMatchObject({ nombre: "ana", avatar: "p01" });
  });

  it("muestra el correo, la declaración de edad, el 2FA desactivado y las sesiones", async () => {
    renderizar();
    expect(await screen.findByText("yo@ejemplo.com", { exact: false })).toBeInTheDocument();
    expect(
      screen.getByText(/Declaración de mayoría de edad registrada el 2026-11-27/),
    ).toBeInTheDocument();
    expect(screen.getByText("Desactivada")).toBeInTheDocument();
    expect(screen.getByText(/esta sesión/)).toBeInTheDocument();
  });

  it("cambiar el correo: pide la contraseña y deja el nuevo pendiente de confirmar", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Cambiar correo" }));
    const modal = await screen.findByRole("dialog", { name: "Cambiar correo" });
    const enviar = within(modal).getByRole("button", { name: "Enviar enlace de confirmación" });
    expect(enviar).toBeDisabled(); // without password
    await usuario.type(within(modal).getByLabelText("Nuevo correo"), "no-es-correo");
    await usuario.type(within(modal).getByLabelText("Contraseña"), "mi-clave");
    await usuario.click(enviar);
    expect(await within(modal).findByRole("alert")).toHaveTextContent("Escribe un correo válido");
    await usuario.clear(within(modal).getByLabelText("Nuevo correo"));
    await usuario.type(within(modal).getByLabelText("Nuevo correo"), "nuevo@ejemplo.com");
    await usuario.click(enviar);
    expect(
      await within(modal).findByText(/Hemos enviado un enlace de confirmación/),
    ).toBeInTheDocument();
    await usuario.click(within(modal).getByRole("button", { name: "Hecho" }));
    expect(screen.getByText(/Pendiente de confirmar: nuevo@ejemplo.com/)).toBeInTheDocument();
    expect(screen.getByText(/yo@ejemplo.com/)).toBeInTheDocument(); // the current one is still valid
  });

  it("correo de recuperación: sin configurar sale un aviso amarillo suave; configurarlo lo deja pendiente y se puede quitar", async () => {
    const usuario = userEvent.setup();
    renderizar();
    expect(await screen.findByTestId("rec-sin-configurar")).toHaveTextContent(
      "Correo de recuperación sin configurar",
    );
    await usuario.click(screen.getByRole("button", { name: "Configurar" }));
    const modal = await screen.findByRole("dialog", { name: "Correo de recuperación" });
    const guardar = within(modal).getByRole("button", { name: "Guardar" });
    expect(guardar).toBeDisabled(); // no email typed
    expect(within(modal).queryByLabelText("Contraseña")).toBeNull(); // without password
    await usuario.type(within(modal).getByLabelText("Correo de recuperación"), "no-es-correo");
    await usuario.click(guardar);
    expect(await within(modal).findByRole("alert")).toHaveTextContent("Escribe un correo válido");
    await usuario.clear(within(modal).getByLabelText("Correo de recuperación"));
    await usuario.type(
      within(modal).getByLabelText("Correo de recuperación"),
      "respaldo@ejemplo.com",
    );
    await usuario.click(guardar);
    expect(
      await within(modal).findByText(/Hemos enviado un enlace de confirmación/),
    ).toBeInTheDocument();
    await usuario.click(within(modal).getByRole("button", { name: "Hecho" }));
    expect(screen.queryByTestId("rec-sin-configurar")).toBeNull();
    expect(screen.getByTestId("rec-configurado")).toHaveTextContent(
      "Falta confirmar respaldo@ejemplo.com",
    );
    await usuario.click(screen.getByRole("button", { name: "Quitar" }));
    const quitar = await screen.findByRole("dialog", { name: "Quitar el correo de recuperación" });
    expect(within(quitar).queryByLabelText("Contraseña")).toBeNull();
    await usuario.click(within(quitar).getByRole("button", { name: "Quitar" }));
    expect(await screen.findByTestId("rec-sin-configurar")).toBeInTheDocument();
  });

  it("correo de recuperación igual al de acceso (ya verificado): queda confirmado al instante, sin aviso", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Configurar" }));
    const modal = await screen.findByRole("dialog", { name: "Correo de recuperación" });
    await usuario.type(within(modal).getByLabelText("Correo de recuperación"), "yo@ejemplo.com");
    await usuario.click(within(modal).getByRole("button", { name: "Guardar" }));
    expect(await within(modal).findByText("Guardado: ya está confirmado.")).toBeInTheDocument();
    expect(within(modal).queryByRole("alert")).toBeNull();
  });

  it("cambiar un correo de recuperación ya guardado pide una segunda confirmación; ponerlo la primera vez, no", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Configurar" }));
    const primero = await screen.findByRole("dialog", { name: "Correo de recuperación" });
    await usuario.type(
      within(primero).getByLabelText("Correo de recuperación"),
      "respaldo@ejemplo.com",
    );
    await usuario.click(within(primero).getByRole("button", { name: "Guardar" }));
    expect(await within(primero).findByText(/Hemos enviado un enlace/)).toBeInTheDocument(); // without "are you sure?"
    await usuario.click(within(primero).getByRole("button", { name: "Hecho" }));
    await usuario.click(screen.getByRole("button", { name: "Cambiar" }));
    const modal = await screen.findByRole("dialog", { name: "Correo de recuperación" });
    await usuario.type(within(modal).getByLabelText("Correo de recuperación"), "otro@ejemplo.com");
    await usuario.click(within(modal).getByRole("button", { name: "Guardar" }));
    expect(await within(modal).findByTestId("rec-seguro")).toHaveTextContent("otro@ejemplo.com");
    await usuario.click(within(modal).getByRole("button", { name: "Atrás" }));
    expect(within(modal).getByLabelText("Correo de recuperación")).toBeInTheDocument();
    await usuario.click(within(modal).getByRole("button", { name: "Guardar" }));
    await usuario.click(await within(modal).findByRole("button", { name: "Sí, cambiar" }));
    expect(await within(modal).findByText(/Hemos enviado un enlace/)).toBeInTheDocument();
  });

  it("cambiar la contraseña: contraseña equivocada y nueva demasiado corta se avisan; al acabar, por defecto, se cierran TODAS las sesiones", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Cambiar contraseña" }));
    const modal = await screen.findByRole("dialog", { name: "Cambiar contraseña" });
    await usuario.type(within(modal).getByLabelText("Contraseña actual"), "incorrecta");
    await usuario.type(within(modal).getByLabelText("Contraseña nueva"), "corta");
    await usuario.click(within(modal).getByRole("button", { name: "Cambiar contraseña" }));
    // Several things fail at once: general notice with everything required.
    expect(await within(modal).findByRole("alert")).toHaveTextContent(
      /mínimo 12 caracteres.*mayúscula.*minúscula.*símbolo/,
    );
    // Only ONE thing fails: it says which.
    await usuario.clear(within(modal).getByLabelText("Contraseña nueva"));
    await usuario.type(within(modal).getByLabelText("Contraseña nueva"), "UnaClaveLarga123");
    await usuario.click(within(modal).getByRole("button", { name: "Cambiar contraseña" }));
    expect(await within(modal).findByRole("alert")).toHaveTextContent(
      "La contraseña debe tener al menos un símbolo",
    );
    await usuario.clear(within(modal).getByLabelText("Contraseña nueva"));
    await usuario.type(within(modal).getByLabelText("Contraseña nueva"), "Una-clave-larga-1");
    await usuario.click(within(modal).getByRole("button", { name: "Cambiar contraseña" }));
    expect(await within(modal).findByRole("alert")).toHaveTextContent(
      "La contraseña no es correcta",
    );
    await usuario.clear(within(modal).getByLabelText("Contraseña actual"));
    await usuario.type(within(modal).getByLabelText("Contraseña actual"), "la-de-siempre");
    await usuario.click(within(modal).getByRole("button", { name: "Cambiar contraseña" }));
    expect(
      await screen.findByText(/Contraseña cambiada. Se han cerrado todas las sesiones/),
    ).toBeInTheDocument();
  });

  it("cambiar la contraseña: el selector de sesiones sale en «cerrar todas»; con «Mantener todas» las sesiones siguen", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Cambiar contraseña" }));
    const modal = await screen.findByRole("dialog", { name: "Cambiar contraseña" });
    const sel = within(modal).getByLabelText("Qué hacer con tus sesiones");
    expect(sel).toHaveValue("all");
    expect(Array.from((sel as HTMLSelectElement).options).map((o) => o.value)).toEqual([
      "all",
      "others",
      "none",
    ]);
    await usuario.selectOptions(sel, "none");
    await usuario.type(within(modal).getByLabelText("Contraseña actual"), "la-de-siempre");
    await usuario.type(within(modal).getByLabelText("Contraseña nueva"), "Una-clave-larga-1");
    await usuario.click(within(modal).getByRole("button", { name: "Cambiar contraseña" }));
    expect(
      await screen.findByText(/Contraseña cambiada. Tus sesiones siguen abiertas/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText(/Firefox en Windows/)).toBeInTheDocument();
  });

  it("cambiar la contraseña con «Cerrar las demás y seguir aquí»: solo queda esta sesión y no hay que volver a entrar", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Cambiar contraseña" }));
    const modal = await screen.findByRole("dialog", { name: "Cambiar contraseña" });
    await usuario.selectOptions(
      within(modal).getByLabelText("Qué hacer con tus sesiones"),
      "others",
    );
    await usuario.type(within(modal).getByLabelText("Contraseña actual"), "la-de-siempre");
    await usuario.type(within(modal).getByLabelText("Contraseña nueva"), "Una-clave-larga-1");
    await usuario.click(within(modal).getByRole("button", { name: "Cambiar contraseña" }));
    expect(
      await screen.findByText(/Contraseña cambiada. Tus sesiones siguen abiertas/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Firefox en Windows/)).toBeNull();
  });

  it("la opción elegida en Mi cuenta → Seguridad sale preseleccionada al cambiar la contraseña", async () => {
    const usuario = userEvent.setup();
    sessionStorage.setItem("jah-sesion-demo", JSON.stringify(personas.normal));
    const fuente = crearFuenteDatosMock(0);
    await fuente.ajustes.guardar({ seguridad: { sesionesAlCambiarClave: "others" } });
    renderizar("normal", "cuenta", fuente);
    await usuario.click(await screen.findByRole("button", { name: "Cambiar contraseña" }));
    const modal = await screen.findByRole("dialog", { name: "Cambiar contraseña" });
    await vi.waitFor(() =>
      expect(within(modal).getByLabelText("Qué hacer con tus sesiones")).toHaveValue("others"),
    );
  });

  it("activar el 2FA: código malo no activa; el bueno muestra los 10 códigos de recuperación una vez", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("switch", { name: "Verificación en dos pasos" }));
    const modal = await screen.findByRole("dialog", {
      name: "Activar la verificación en dos pasos",
    });
    // Step 0 (normal user): choose the method. Here, the authenticator app.
    await usuario.click(
      within(modal).getByRole("button", { name: "Aplicación autenticadora (recomendada)" }),
    );
    // Step 1: the password (re-authentication). With a wrong one no key is shown.
    expect(within(modal).queryByTestId("clave-2fa")).toBeNull();
    await usuario.type(within(modal).getByLabelText("Contraseña"), "incorrecta");
    await usuario.click(within(modal).getByRole("button", { name: "Continuar" }));
    expect(await within(modal).findByRole("alert")).toHaveTextContent("contraseña no es correcta");
    expect(within(modal).queryByTestId("clave-2fa")).toBeNull();
    await usuario.clear(within(modal).getByLabelText("Contraseña"));
    await usuario.type(within(modal).getByLabelText("Contraseña"), "mi-clave");
    await usuario.click(within(modal).getByRole("button", { name: "Continuar" }));
    await waitFor(() =>
      expect(within(modal).getByTestId("clave-2fa")).toHaveTextContent("JBSWY3DPEHPK3PXP"),
    );
    // Besides the typed key, the QR is drawn to scan it.
    expect(await within(modal).findByTestId("qr-2fa")).toHaveAttribute(
      "src",
      expect.stringMatching(/^data:image\/png;base64,/),
    );
    const verificar = within(modal).getByRole("button", { name: "Verificar y activar" });
    expect(verificar).toBeDisabled();
    await usuario.type(within(modal).getByLabelText("Código de 6 dígitos"), "000000");
    await usuario.click(verificar);
    expect(await within(modal).findByRole("alert")).toHaveTextContent("El código no es correcto");
    await usuario.clear(within(modal).getByLabelText("Código de 6 dígitos"));
    await usuario.type(within(modal).getByLabelText("Código de 6 dígitos"), "123456");
    await usuario.click(verificar);
    const lista = await within(modal).findByTestId("codigos-recuperacion");
    expect(within(lista).getAllByRole("listitem")).toHaveLength(10);
    expect(within(modal).getByText(/no se volverán a mostrar/)).toBeInTheDocument();
    await usuario.click(within(modal).getByRole("button", { name: "Hecho" }));
    expect(screen.getByText("Activada")).toBeInTheDocument();
    // The codes are no longer seen on screen.
    expect(screen.queryByTestId("codigos-recuperacion")).not.toBeInTheDocument();
  });

  it("2FA por correo: se elige, se manda el código, se activa y la cuenta lo dice; para acciones sensibles pide la aplicación", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("switch", { name: "Verificación en dos pasos" }));
    const modal = await screen.findByRole("dialog", {
      name: "Activar la verificación en dos pasos",
    });
    // On choosing email it is warned that tokens cannot be generated with it.
    expect(within(modal).getByText(/no podrás generar tokens/)).toBeInTheDocument();
    await usuario.click(within(modal).getByRole("button", { name: "Código por correo" }));
    await usuario.type(within(modal).getByLabelText("Contraseña"), "mi-clave");
    await usuario.click(within(modal).getByRole("button", { name: "Continuar" }));
    expect(await within(modal).findByText(/Te hemos enviado un código de 6 dígitos/)).toBeVisible();
    await usuario.type(within(modal).getByLabelText("Código de 6 dígitos"), "123456");
    await usuario.click(within(modal).getByRole("button", { name: "Verificar y activar" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Activar la verificación en dos pasos" }),
      ).toBeNull(),
    );
    expect(screen.getByText("Activada (por correo)")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Verificación en dos pasos" })).toBeChecked();
    // Turning it off with the switch opens the window asking for the password (it does not turn off by itself).
    await usuario.click(screen.getByRole("switch", { name: "Verificación en dos pasos" }));
    expect(
      await screen.findByRole("dialog", { name: "Desactivar la verificación en dos pasos" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Verificación en dos pasos" })).toBeChecked();
    // It can be switched to the authenticator app (strong factor).
    expect(
      screen.getByRole("button", { name: "Usar aplicación autenticadora" }),
    ).toBeInTheDocument();
  });

  it("el titular no puede desactivar el 2FA (es obligatorio para quien administra); un usuario normal sí", async () => {
    const usuario = userEvent.setup();
    const { unmount } = renderizar("titular");
    await usuario.click(await screen.findByRole("switch", { name: "Verificación en dos pasos" }));
    const modal = await screen.findByRole("dialog", {
      name: "Activar la verificación en dos pasos",
    });
    await usuario.type(within(modal).getByLabelText("Contraseña"), "mi-clave");
    await usuario.click(within(modal).getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(within(modal).getByTestId("clave-2fa")).toHaveTextContent("JBSWY"));
    await usuario.type(within(modal).getByLabelText("Código de 6 dígitos"), "123456");
    await usuario.click(within(modal).getByRole("button", { name: "Verificar y activar" }));
    await usuario.click(await within(modal).findByRole("button", { name: "Hecho" }));
    // On (aria-checked) and locked: it cannot be turned off.
    const interruptor = screen.getByRole("switch", { name: "Verificación en dos pasos" });
    expect(interruptor).toBeChecked();
    expect(interruptor).toBeDisabled();
    expect(screen.getByText(/obligatoria para tu rol de administración/)).toBeInTheDocument();
    unmount();
  });

  it("añadir una passkey y cerrar las demás sesiones", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(await screen.findByRole("button", { name: "Añadir passkey" }));
    expect(await screen.findByText("Passkey añadida")).toBeInTheDocument();
    expect(screen.getByText(/Passkey 1/)).toBeInTheDocument();
    expect(screen.getByText("Passkeys: 1")).toBeInTheDocument();
    // Removing it (with confirmation) returns the counter to "None".
    await usuario.click(screen.getByRole("button", { name: "Quitar la passkey Passkey 1" }));
    await usuario.click(await screen.findByRole("button", { name: "Quitar" }));
    expect(await screen.findByText("Passkey quitada")).toBeInTheDocument();
    expect(screen.getByText("Passkeys: Ninguna")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Añadir passkey" }));
    await screen.findByText("Passkeys: 1");
    // Second confirmation: cancelling closes nothing; confirming does.
    await usuario.click(screen.getByRole("button", { name: "Cerrar otras sesiones" }));
    const aviso = await screen.findByRole("dialog", { name: "Cerrar las demás sesiones" });
    expect(within(aviso).queryByText(/No volver a mostrar/)).not.toBeInTheDocument();
    await usuario.click(within(aviso).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByText("Se han cerrado las demás sesiones")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar otras sesiones" })).toBeEnabled();
    await usuario.click(screen.getByRole("button", { name: "Cerrar otras sesiones" }));
    await usuario.click(
      within(await screen.findByRole("dialog", { name: "Cerrar las demás sesiones" })).getByRole(
        "button",
        { name: "Cerrar otras sesiones" },
      ),
    );
    expect(await screen.findByText("Se han cerrado las demás sesiones")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar otras sesiones" })).toBeDisabled();
  });

  it("cerrar UNA sesión pide una segunda confirmación con el nombre del dispositivo", async () => {
    const usuario = userEvent.setup();
    renderizar();
    const botones = await screen.findAllByRole("button", { name: /^Cerrar la sesión de / });
    const antes = botones.length;
    expect(antes).toBeGreaterThan(0);
    await usuario.click(botones[0]!);
    const aviso = await screen.findByRole("dialog", { name: "Cerrar sesión de un dispositivo" });
    expect(aviso).toHaveTextContent(/¿Seguro que quieres cerrar la sesión de/);
    // Cancel: the same sessions remain and no "closed" notice.
    await usuario.click(within(aviso).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByText("Sesión cerrada")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Cerrar la sesión de / })).toHaveLength(antes);
    // Confirm: it is closed.
    await usuario.click(screen.getAllByRole("button", { name: /^Cerrar la sesión de / })[0]!);
    await usuario.click(
      within(
        await screen.findByRole("dialog", { name: "Cerrar sesión de un dispositivo" }),
      ).getByRole("button", { name: "Cerrar" }),
    );
    expect(await screen.findByText("Sesión cerrada")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryAllByRole("button", { name: /^Cerrar la sesión de / })).toHaveLength(
        antes - 1,
      ),
    );
  });
});

describe("Privacidad y datos: declaraciones, datos y baja", () => {
  it("lista mis declaraciones de confianza y exporta todo el registro en JSON", async () => {
    const usuario = userEvent.setup();
    renderizar("normal", "privacidad");
    expect(await screen.findByText("mcp.ejemplo.org")).toBeInTheDocument();
    expect(screen.getByText("Alta del servidor")).toBeInTheDocument();
    expect(screen.getByText("Vigente")).toBeInTheDocument();
    expect(screen.getByText(/no se puede borrar ni modificar/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Exportar todo el registro" }));
    await waitFor(() => expect(descargas).toHaveLength(1));
    expect(descargas[0]?.nombre).toBe("mis-declaraciones-jhesclusa.json");
    expect(JSON.stringify(descargas[0]?.contenido)).toContain("mcp.ejemplo.org");
  });

  it("una declaración de un servidor que ya quité sigue en el registro, marcada como revocada", async () => {
    const fuente = crearFuenteDatosMock(0);
    await fuente.servidores.eliminar("s-ejemplo", "Ejemplo genérico");
    const declaraciones = await fuente.servidores.declaraciones();
    expect(declaraciones).toHaveLength(1);
    expect(declaraciones[0]?.revocadaEn).toEqual(expect.any(String));
  });

  it("añadir y reconfirmar suman declaraciones al registro (la más reciente, primero)", async () => {
    const fuente = crearFuenteDatosMock(0, { externoCambiado: true });
    await fuente.servidores.reconfirmar("s-notas", { clave: "mi-clave", idioma: "es" });
    const d = await fuente.servidores.declaraciones();
    expect(d.map((x) => [x.secuencia, x.motivo])).toEqual([
      [3, "reconfirmacion"],
      [2, "alta"],
      [1, "alta"],
    ]);
  });

  it("descargar mis datos: incluye lo mío y NUNCA secretos (ni valores de tokens ni credenciales)", async () => {
    const usuario = userEvent.setup();
    renderizar("normal", "privacidad");
    await usuario.click(
      await screen.findByRole("button", { name: "Ver y descargar mis datos (JSON o CSV)" }),
    );
    // It is seen first; nothing is downloaded until "Download JSON" is pressed.
    expect(await screen.findByTestId("vista-datos")).toBeInTheDocument();
    expect(descargas).toHaveLength(0);
    await usuario.click(screen.getByRole("button", { name: "Descargar JSON" }));
    await waitFor(() => expect(descargas).toHaveLength(1));
    const texto = JSON.stringify(descargas[0]?.contenido);
    expect(descargas[0]?.nombre).toBe("mis-datos-jhesclusa.json");
    expect(texto).toContain("yo@ejemplo.com");
    expect(texto).toContain("Claude Code — portátil"); // token name
    expect(texto).not.toMatch(/jah_ejemplo_|password|clave|secreto|Bearer/i);
  });

  it("perfil: pulsar Guardar con el nombre completo vacío lo señala en el campo y junto al botón", async () => {
    renderizar();
    const tarjeta = await screen.findByTestId("tarjeta-perfil");
    await userEvent.click(within(tarjeta).getByRole("button", { name: "Editar" }));
    await userEvent.type(within(tarjeta).getByLabelText("Nombre de usuario"), "x");
    await userEvent.click(within(tarjeta).getByRole("button", { name: "Guardar cambios" }));
    expect(within(tarjeta).getByLabelText("Nombre completo")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(within(tarjeta).getByText(/El nombre completo es obligatorio/)).toBeInTheDocument();
    expect(within(tarjeta).getByText(/Faltan datos obligatorios/)).toBeInTheDocument();
    await userEvent.type(within(tarjeta).getByLabelText("Nombre completo"), "Ana López");
    expect(within(tarjeta).queryByText(/El nombre completo es obligatorio/)).toBeNull();
  });

  it("descargar mis datos en CSV: columnas campo,valor, sin secretos", async () => {
    const usuario = userEvent.setup();
    renderizar("normal", "privacidad");
    await usuario.click(
      await screen.findByRole("button", { name: "Ver y descargar mis datos (JSON o CSV)" }),
    );
    await screen.findByTestId("vista-datos");
    await usuario.click(screen.getByRole("button", { name: "Descargar CSV" }));
    await waitFor(() => expect(descargas).toHaveLength(1));
    expect(descargas[0]?.nombre).toBe("mis-datos-jhesclusa.csv");
    const texto = String(descargas[0]?.contenido);
    expect(texto.startsWith("campo,valor\r\n")).toBe(true);
    expect(texto).toContain("cuenta.correo,yo@ejemplo.com");
    expect(texto).not.toMatch(/jah_ejemplo_|password|secreto|Bearer/i);
  });

  it("borrar la cuenta: casilla y contraseña obligatorias; programa la baja a 14 días y se puede cancelar", async () => {
    const usuario = userEvent.setup();
    renderizar("normal", "privacidad");
    await usuario.click(await screen.findByRole("button", { name: "Borrar mi cuenta" }));
    const modal = await screen.findByRole("dialog", { name: "Borrar mi cuenta" });
    const confirmar = within(modal).getByRole("button", { name: "Programar la baja" });
    const casilla = within(modal).getByRole("checkbox");
    expect(casilla).not.toBeChecked(); // never pre-ticked
    expect(confirmar).toBeDisabled();
    await usuario.click(casilla);
    expect(confirmar).toBeDisabled(); // password missing
    await usuario.type(within(modal).getByLabelText("Contraseña"), "incorrecta");
    await usuario.click(confirmar);
    expect(await within(modal).findByRole("alert")).toHaveTextContent(
      "no se ha programado la baja",
    );
    await usuario.clear(within(modal).getByLabelText("Contraseña"));
    await usuario.type(within(modal).getByLabelText("Contraseña"), "mi-clave");
    await usuario.click(confirmar);
    expect(
      await screen.findByText(
        /Baja programada: tu cuenta y tus datos se eliminarán el \d{4}-\d{2}-\d{2} \(quedan \d+ día/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Borrar mi cuenta" })).toBeDisabled();
    await usuario.click(screen.getByRole("button", { name: "Cancelar la baja" }));
    expect(await screen.findByText("Baja cancelada")).toBeInTheDocument();
    expect(screen.queryByText(/Baja programada:/)).not.toBeInTheDocument();
  });
});
