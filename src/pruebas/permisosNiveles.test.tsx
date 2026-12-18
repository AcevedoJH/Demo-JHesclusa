// Permissions by AREA and LEVEL: the owner's form (indented, collapsible levels, with date and time) and
// what a delegate sees in Users and Invitations according to their level. The server repeats all this (another suite).
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CamposPermisos } from "@/componentes/administracion/CamposPermisos";
import { Invitaciones } from "@/componentes/administracion/Invitaciones";
import { Usuarios } from "@/componentes/administracion/Usuarios";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import type { PermisoAdmin, Usuario } from "@/datos/tipos";
import { cumple, expandirPermisos } from "@/lib/permisos";
import { TITULAR_PRUEBA, delegadoPrueba } from "./usuariosPrueba";

beforeEach(() => localStorage.clear());

describe("expandirPermisos y cumple", () => {
  it("«gestionar» incluye el nivel de abajo, y el titular cumple con todo", () => {
    expect(expandirPermisos(["users_manage"])).toEqual(["users_view", "users_manage"]);
    expect(expandirPermisos(["invitations_manage", "moderation_view"])).toEqual([
      "moderation_view",
      "invitations_send",
      "invitations_manage",
    ]);
    const d = delegadoPrueba(["users_manage"]);
    expect(cumple(d, "users_view")).toBe(true);
    expect(cumple(d, "users_manage")).toBe(true);
    expect(cumple(d, "moderation_view")).toBe(false);
    expect(cumple(d, "owner")).toBe(false);
    expect(cumple(TITULAR_PRUEBA, "owner")).toBe(true);
  });
});

describe("CamposPermisos: niveles, plegado y hora", () => {
  function Caja({ alCambiar }: { alCambiar: (p: PermisoAdmin[], c: string) => void }) {
    const [permisos, setPermisos] = useState<PermisoAdmin[]>([]);
    const [caduca, setCaduca] = useState("");
    return (
      <Proveedores usuarioInicial={TITULAR_PRUEBA}>
        <CamposPermisos
          permisos={permisos}
          onPermisos={(p) => {
            setPermisos(p);
            alCambiar(p, caduca);
          }}
          caduca={caduca}
          onCaduca={(c) => {
            setCaduca(c);
            alCambiar(permisos, c);
          }}
        />
      </Proveedores>
    );
  }

  it("marcar un área por fuera da «ver y gestionar»; se puede bajar a «solo ver» y quitar", async () => {
    const cambios = vi.fn();
    const usuario = userEvent.setup();
    render(<Caja alCambiar={cambios} />);
    await usuario.click(screen.getByRole("checkbox", { name: "Puede ver usuarios" }));
    expect(cambios).toHaveBeenLastCalledWith(["users_view", "users_manage"], "");
    const grupo = screen.getByRole("radiogroup", { name: "Puede ver usuarios" });
    expect(within(grupo).getByRole("radio", { name: /Ver y gestionar/ })).toBeChecked();
    await usuario.click(within(grupo).getByRole("radio", { name: /Solo ver/ }));
    expect(cambios).toHaveBeenLastCalledWith(["users_view"], "");
    // Another area is not touched.
    await usuario.click(screen.getByRole("checkbox", { name: "Puede invitar a gente" }));
    expect(cambios).toHaveBeenLastCalledWith(
      ["users_view", "invitations_send", "invitations_manage"],
      "",
    );
    await usuario.click(screen.getByRole("radio", { name: /Solo invitar/ }));
    expect(cambios).toHaveBeenLastCalledWith(["users_view", "invitations_send"], "");
    await usuario.click(screen.getByRole("checkbox", { name: "Puede ver usuarios" }));
    expect(cambios).toHaveBeenLastCalledWith(["invitations_send"], "");
    expect(screen.queryByRole("radiogroup", { name: "Puede ver usuarios" })).toBeNull();
  });

  it("las opciones de cada área se pliegan y se despliegan sin cambiar lo concedido", async () => {
    const cambios = vi.fn();
    const usuario = userEvent.setup();
    render(<Caja alCambiar={cambios} />);
    await usuario.click(screen.getByRole("checkbox", { name: "Puede revisar la moderación" }));
    expect(screen.getByRole("radiogroup", { name: "Puede revisar la moderación" })).toBeVisible();
    const boton = screen.getByRole("button", { name: /Plegar o desplegar.*moderación/ });
    expect(boton).toHaveAttribute("aria-expanded", "true");
    await usuario.click(boton);
    expect(boton).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("radiogroup", { name: "Puede revisar la moderación" })).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Puede revisar la moderación" })).toBeChecked();
    await usuario.click(boton);
    expect(screen.getByRole("radiogroup", { name: "Puede revisar la moderación" })).toBeVisible();
  });

  it("la flecha de cada área está siempre visible y deja ver los niveles sin marcar nada", async () => {
    const cambios = vi.fn();
    const usuario = userEvent.setup();
    render(<Caja alCambiar={cambios} />);
    const boton = screen.getByRole("button", { name: /Plegar o desplegar.*usuarios/ });
    expect(boton).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("radiogroup", { name: "Puede ver usuarios" })).toBeNull();
    await usuario.click(boton);
    expect(screen.getByRole("radiogroup", { name: "Puede ver usuarios" })).toBeVisible();
    expect(screen.getByRole("checkbox", { name: "Puede ver usuarios" })).not.toBeChecked();
    expect(cambios).not.toHaveBeenCalled();
    // Choosing a level ticks the area.
    await usuario.click(screen.getByRole("radio", { name: /^Solo ver/ }));
    expect(screen.getByRole("checkbox", { name: "Puede ver usuarios" })).toBeChecked();
  });

  it("avisa de lo que nunca se delega", () => {
    render(<Caja alCambiar={vi.fn()} />);
    expect(screen.getByText(/NO se delega nunca: bloquear o borrar cuentas/)).toBeInTheDocument();
  });

  it("la caducidad es fecha + hora: entrega un instante ISO; sin hora vale hasta las 23:59; «Sin caducidad» la vacía", async () => {
    const cambios = vi.fn();
    const usuario = userEvent.setup();
    render(<Caja alCambiar={cambios} />);
    // Date and time appear only with "Customise".
    expect(screen.queryByLabelText("Fecha")).toBeNull();
    await usuario.selectOptions(screen.getByLabelText("El permiso caduca en:"), "Personalizar");
    const hora = screen.getByLabelText("Hora") as HTMLInputElement;
    expect(hora).toBeDisabled(); // without a date there is no time
    await usuario.type(screen.getByLabelText("Fecha"), "2030-06-15");
    expect(hora).toBeEnabled();
    // Without a time: 23:59 Madrid (summer, UTC+2) = 21:59 UTC.
    expect(cambios).toHaveBeenLastCalledWith([], "2030-06-15T21:59:00.000Z");
    await usuario.type(hora, "15:30");
    expect(cambios).toHaveBeenLastCalledWith([], "2030-06-15T13:30:00.000Z");
    await usuario.selectOptions(screen.getByLabelText("El permiso caduca en:"), "Sin caducidad");
    expect(cambios).toHaveBeenLastCalledWith([], "");
    expect(screen.queryByLabelText("Fecha")).toBeNull();
  });

  it("el atajo «1 hora» rellena fecha y hora de dentro de una hora", async () => {
    const cambios = vi.fn();
    const usuario = userEvent.setup();
    render(<Caja alCambiar={cambios} />);
    const antes = Date.now();
    await usuario.selectOptions(screen.getByLabelText("El permiso caduca en:"), "1 hora");
    await usuario.selectOptions(screen.getByLabelText("El permiso caduca en:"), "Personalizar");
    const iso = cambios.mock.lastCall![1] as string;
    const dentro = Date.parse(iso) - antes;
    expect(dentro).toBeGreaterThan(55 * 60_000);
    expect(dentro).toBeLessThan(65 * 60_000);
    expect((screen.getByLabelText("Hora") as HTMLInputElement).value).toMatch(/^\d{2}:\d{2}$/);
  });
});

function pantalla(usuario: Usuario, hijo: React.ReactNode) {
  return render(
    <Proveedores usuarioInicial={usuario}>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>{hijo}</ProveedorDatos>
    </Proveedores>,
  );
}

describe("Usuarios vistos por un delegado", () => {
  it("«solo ver»: el botón dice «Ver»; la ficha es de consulta (sin roles, medidas, 2FA ni registro)", async () => {
    const usuario = userEvent.setup();
    pantalla(delegadoPrueba(["users_view"]), <Usuarios />);
    await screen.findByText("Mostrando 10 de 41 usuarios");
    await usuario.type(screen.getByLabelText("Buscar por nombre o correo"), "ana.lopez@");
    await usuario.click(await screen.findByRole("button", { name: "Ver: Ana López" }));
    const modal = await screen.findByRole("dialog", { name: "Ana López" });
    expect(within(modal).getByText(/permiso es de solo ver/)).toBeInTheDocument();
    expect(within(modal).queryByRole("radio", { name: "Administrador" })).toBeNull();
    expect(within(modal).queryByRole("button", { name: "Guardar permisos" })).toBeNull();
    expect(within(modal).queryByRole("button", { name: "Ver registro" })).toBeNull();
    expect(within(modal).queryByTestId("reinicio-2fa")).toBeNull();
    expect(within(modal).queryByRole("button", { name: /^Suspender/ })).toBeNull();
    // And the real name is not shown.
    expect(within(modal).queryByText(/solo para moderación/)).toBeNull();
  });

  it("«ver y gestionar»: puede suspender, ver el registro y reiniciar el 2FA, pero NUNCA bloquear ni borrar", async () => {
    const usuario = userEvent.setup();
    pantalla(delegadoPrueba(["users_manage"]), <Usuarios />);
    await screen.findByText("Mostrando 10 de 41 usuarios");
    await usuario.type(screen.getByLabelText("Buscar por nombre o correo"), "ana.lopez@");
    await usuario.click(await screen.findByRole("button", { name: "Gestionar: Ana López" }));
    const modal = await screen.findByRole("dialog", { name: "Ana López" });
    expect(within(modal).getByRole("button", { name: "Ver registro" })).toBeInTheDocument();
    expect(within(modal).getByTestId("reinicio-2fa")).toBeInTheDocument();
    expect(await within(modal).findByRole("button", { name: /^Suspender/ })).toBeInTheDocument();
    expect(within(modal).queryByRole("button", { name: /^Bloquear/ })).toBeNull();
    expect(within(modal).queryByRole("button", { name: /^Borrar/ })).toBeNull();
    expect(within(modal).getByText(/solo el titular/i)).toBeInTheDocument();
    // It never changes administrator roles.
    expect(within(modal).queryByRole("radio", { name: "Administrador" })).toBeNull();
  });

  it("no puede gestionar a otro administrador: la ficha lo dice y no ofrece nada", async () => {
    const usuario = userEvent.setup();
    pantalla(delegadoPrueba(["users_manage"]), <Usuarios />);
    await screen.findByText("Mostrando 10 de 41 usuarios");
    await usuario.type(screen.getByLabelText("Buscar por nombre o correo"), "luis.lopez@");
    await usuario.click(await screen.findByRole("button", { name: "Gestionar: Luis López" }));
    const modal = await screen.findByRole("dialog", { name: "Luis López" });
    expect(within(modal).getByText(/solo el titular puede gestionarla/)).toBeInTheDocument();
    expect(within(modal).queryByRole("button", { name: "Ver registro" })).toBeNull();
    expect(within(modal).queryByTestId("reinicio-2fa")).toBeNull();
    await waitFor(() =>
      expect(within(modal).queryByRole("button", { name: /^Suspender/ })).toBeNull(),
    );
  });
});

describe("Invitaciones vistas por un delegado", () => {
  it("«solo invitar»: crea y reenvía, pero no regenera, revoca ni borra; y no puede invitar a administradores", async () => {
    const usuario = userEvent.setup();
    pantalla(delegadoPrueba(["invitations_send"]), <Invitaciones />);
    expect(await screen.findByText("ana@ejemplo.com")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Reenviar enlace:/ })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Regenerar código:/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Revocar:/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Borrar:/ })).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "+ Invitar" }));
    const modal = await screen.findByRole("dialog", { name: "Invitar a una persona" });
    expect(within(modal).queryByRole("radio", { name: /Administrador/ })).toBeNull();
    expect(within(modal).queryByText("Permisos de administrador")).toBeNull();
  });

  it("«invitar y gestionar»: además regenera y revoca", async () => {
    pantalla(delegadoPrueba(["invitations_manage"]), <Invitaciones />);
    expect(await screen.findByText("ana@ejemplo.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Regenerar código:/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Revocar:/ })).toBeInTheDocument();
  });

  it("el titular sí ve la opción de invitar a un administrador", async () => {
    const usuario = userEvent.setup();
    pantalla(TITULAR_PRUEBA, <Invitaciones />);
    await usuario.click(await screen.findByRole("button", { name: "+ Invitar" }));
    const modal = await screen.findByRole("dialog", { name: "Invitar a una persona" });
    expect(within(modal).getByRole("radio", { name: /Administrador/ })).toBeInTheDocument();
  });
});
