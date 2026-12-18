// Pruebas de la pantalla «Usuarios» del titular (con la fuente de datos de ejemplo, sin pausas).
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Usuarios } from "@/componentes/administracion/Usuarios";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { TITULAR_PRUEBA } from "./usuariosPrueba";

function renderizar() {
  return render(
    <Proveedores usuarioInicial={TITULAR_PRUEBA}>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <Usuarios />
      </ProveedorDatos>
    </Proveedores>,
  );
}

/** Filas del cuerpo de la tabla (sin la cabecera). */
const filas = () => screen.getAllByRole("row").slice(1);

beforeEach(() => localStorage.clear());

describe("Usuarios: lista, buscador y paginación", () => {
  it("muestra 10 por defecto, por orden alfabético, y el titular no tiene «Gestionar»", async () => {
    renderizar();
    expect(await screen.findByText("Mostrando 10 de 41 usuarios")).toBeInTheDocument();
    expect(filas()).toHaveLength(10);
    expect(within(filas()[0]!).getByText("Álvaro García")).toBeInTheDocument();
    // Privacidad: aviso visible de lo que NO se ve.
    expect(screen.getAllByText(/No ves el contenido de sus publicaciones/).length).toBeGreaterThan(
      0,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Mostrar todos (41)" }));
    const filaTitular = filas().find((f) => within(f).queryByText("Titular", { selector: "b" }));
    expect(filaTitular).toBeDefined();
    expect(
      within(filaTitular!).queryByRole("button", { name: /Gestionar/ }),
    ).not.toBeInTheDocument();
  });

  it("las fechas de última conexión se escriben bien: hoy, ayer, 1 mes, N meses", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText("Mostrando 10 de 41 usuarios");
    await usuario.click(screen.getByRole("button", { name: "Mostrar todos (41)" }));
    expect(screen.getAllByText("hoy").length).toBeGreaterThan(0);
    expect(screen.queryByText(/hace 1 (días|meses)/)).not.toBeInTheDocument();
  });

  it("busca por nombre o por correo, sin distinguir tildes ni mayúsculas", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText("Mostrando 10 de 41 usuarios");
    const buscador = screen.getByLabelText("Buscar por nombre o correo");
    await usuario.type(buscador, "ALVARO");
    expect(await screen.findByText("Mostrando 2 de 2 usuarios")).toBeInTheDocument();
    await usuario.clear(buscador);
    await usuario.type(buscador, "marta.garcia@");
    expect(await screen.findByText("Mostrando 1 de 1 usuarios")).toBeInTheDocument();
    await usuario.clear(buscador);
    await usuario.type(buscador, "no-existe-nadie");
    expect(await screen.findByText("Ningún usuario coincide con la búsqueda.")).toBeInTheDocument();
  });

  it("el selector «Mostrar» (10/20/50/200/Todos) y los botones del final amplían la lista", async () => {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText("Mostrando 10 de 41 usuarios");
    const selector = screen.getByLabelText("Mostrar");
    expect(
      within(selector)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["10", "20", "50", "200", "Todos"]);
    await usuario.selectOptions(selector, "20");
    expect(await screen.findByText("Mostrando 20 de 41 usuarios")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Mostrar 20 más" }));
    expect(await screen.findByText("Mostrando 40 de 41 usuarios")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Mostrar todos (41)" }));
    expect(await screen.findByText("Mostrando 41 de 41 usuarios")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Mostrar todos/ })).not.toBeInTheDocument();
    await usuario.selectOptions(selector, "all");
    expect(filas()).toHaveLength(41);
  });
});

describe("Usuarios: gestionar permisos de administrador", () => {
  /** Busca una cuenta por su correo y abre su ventana de gestión. */
  async function gestionar(correo: string, nombre: string) {
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText("Mostrando 10 de 41 usuarios");
    await usuario.type(screen.getByLabelText("Buscar por nombre o correo"), correo);
    await usuario.click(await screen.findByRole("button", { name: `Gestionar: ${nombre}` }));
    const modal = await screen.findByRole("dialog", { name: nombre });
    return { usuario, modal };
  }

  it("el registro de actividad se abre en una ventana aparte, con copiar, descargar y cerrar", async () => {
    const { usuario, modal } = await gestionar("ana.lopez@", "Ana López");
    await usuario.click(within(modal).getByRole("button", { name: "Ver registro" }));
    const ventana = await screen.findByRole("dialog", {
      name: "Registro de actividad de la cuenta",
    });
    expect(ventana).not.toBe(modal);
    expect(modal).not.toContainElement(ventana); // no se abre dentro de la ficha
    const tabla = await within(ventana).findByTestId("registro-cuenta");
    expect(within(tabla).getByText("acceso.login_fallido")).toBeInTheDocument();
    expect(within(ventana).getByRole("region")).toHaveStyle({ overflow: "auto" });
    expect(within(ventana).getByRole("button", { name: "Copiar" })).toBeEnabled();
    expect(within(ventana).getByRole("button", { name: "Descargar JSON" })).toBeEnabled();
    // Escape cierra solo la ventana del registro; la ficha sigue abierta.
    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Registro de actividad de la cuenta" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Ana López" })).toBeInTheDocument();
    await usuario.click(within(modal).getByRole("button", { name: "Ver registro" }));
    await usuario.click(await screen.findByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog", { name: "Registro de actividad de la cuenta" })).toBeNull();
  });

  it("el titular reinicia la verificación en dos pasos de una cuenta; después ya no ofrece reiniciar", async () => {
    const { usuario, modal } = await gestionar("ana.lopez@", "Ana López");
    const seccion = within(modal).getByTestId("reinicio-2fa");
    await usuario.click(
      within(seccion).getByRole("button", { name: "Reiniciar verificación en dos pasos" }),
    );
    const confirmar = within(seccion).getByRole("button", { name: "Reiniciar" });
    expect(confirmar).toBeDisabled(); // falta la contraseña
    await usuario.type(within(seccion).getByLabelText("Tu contraseña"), "mi-clave");
    await usuario.click(confirmar);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Ana López" })).toBeNull());
    await usuario.click(await screen.findByRole("button", { name: "Gestionar: Ana López" }));
    const otra = await screen.findByRole("dialog", { name: "Ana López" });
    const apartado = within(otra).getByTestId("reinicio-2fa");
    expect(apartado).toHaveTextContent(/no tiene la verificación en dos pasos activada/);
    expect(apartado.querySelector("button")).toBeNull();
  });

  it("dar el rol de administrador con un permiso y una fecha con atajo; la lista lo refleja", async () => {
    const { usuario, modal } = await gestionar("ana.lopez@", "Ana López");
    expect(modal).toHaveTextContent("No ves el contenido de sus publicaciones");
    const guardar = within(modal).getByRole("button", { name: "Guardar permisos" });
    expect(within(modal).queryByText("Permisos de administrador")).not.toBeInTheDocument();
    await usuario.click(within(modal).getByRole("radio", { name: "Administrador" }));
    expect(guardar).toBeDisabled(); // aún sin ningún permiso
    await usuario.click(
      within(modal).getByRole("checkbox", { name: "Puede revisar la moderación" }),
    );
    expect(guardar).toBeDisabled(); // falta la contraseña
    await usuario.type(within(modal).getByLabelText("Tu contraseña"), "mi-clave");
    expect(guardar).toBeEnabled();
    await usuario.selectOptions(within(modal).getByLabelText("El permiso caduca en:"), "1 mes");
    await usuario.selectOptions(
      within(modal).getByLabelText("El permiso caduca en:"),
      "Personalizar",
    );
    expect((within(modal).getByLabelText("Fecha") as HTMLInputElement).value).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    await usuario.click(guardar);
    expect(await screen.findByText("Permisos guardados")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Administrador \(Moderación \(gestionar\) · hasta .+\)/),
    ).toBeInTheDocument();
  });

  it("sin la verificación en dos pasos no se puede dar el rol y la ventana lo explica", async () => {
    const { usuario, modal } = await gestionar("ana.garcia@", "Ana García");
    await usuario.click(within(modal).getByRole("radio", { name: "Administrador" }));
    await usuario.click(within(modal).getByRole("checkbox", { name: "Puede invitar a gente" }));
    expect(
      within(modal).getByText(/aún no tiene la verificación en dos pasos/),
    ).toBeInTheDocument();
    expect(within(modal).getByRole("button", { name: "Guardar permisos" })).toBeDisabled();
  });

  it("quitar el rol: un administrador vuelve a usuario normal", async () => {
    const { usuario, modal } = await gestionar("luis.lopez@", "Luis López");
    // Ya es administrador de Moderación con caducidad.
    expect(within(modal).getByRole("radio", { name: "Administrador" })).toBeChecked();
    expect(
      within(modal).getByRole("checkbox", { name: "Puede revisar la moderación" }),
    ).toBeChecked();
    await usuario.click(within(modal).getByRole("radio", { name: "Usuario" }));
    await usuario.type(within(modal).getByLabelText("Tu contraseña"), "mi-clave");
    await usuario.click(within(modal).getByRole("button", { name: "Guardar permisos" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const fila = screen.getAllByRole("row")[1]!;
    expect(within(fila).getByText("Usuario")).toBeInTheDocument();
    expect(within(fila).queryByText(/Administrador/)).not.toBeInTheDocument();
  });

  it("cambiar permisos de quien ya es administrador (quitarle uno)", async () => {
    const { usuario, modal } = await gestionar("luis.lopez@", "Luis López");
    // Ya tiene solo «Moderación»: al quitársela se queda sin ningún permiso y no se puede guardar.
    await usuario.click(
      within(modal).getByRole("checkbox", { name: "Puede revisar la moderación" }),
    );
    expect(within(modal).getByRole("button", { name: "Guardar permisos" })).toBeDisabled();
    await usuario.click(within(modal).getByRole("checkbox", { name: "Puede invitar a gente" }));
    await usuario.type(within(modal).getByLabelText("Tu contraseña"), "mi-clave");
    await usuario.click(within(modal).getByRole("button", { name: "Guardar permisos" }));
    expect(await screen.findByText(/Administrador \(Invitaciones/)).toBeInTheDocument();
  });

  it("«Sin caducidad» vacía la fecha y «Cancelar» cierra sin guardar nada", async () => {
    const { usuario, modal } = await gestionar("luis.lopez@", "Luis López");
    const fecha = within(modal).getByLabelText("Fecha") as HTMLInputElement;
    expect(fecha.value).not.toBe("");
    await usuario.selectOptions(
      within(modal).getByLabelText("El permiso caduca en:"),
      "Sin caducidad",
    );
    expect(within(modal).queryByLabelText("Fecha")).toBeNull();
    await usuario.click(within(modal).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Administrador \(Moderación \(gestionar\) · hasta/),
    ).toBeInTheDocument();
  });
});
