// Whoever lacks permission for an administration screen does not see it even for an instant:
// the panel frame does not even mount its content (and returns them to the inbox).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { PanelLayout } from "@/componentes/estructura/PanelLayout";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { ProveedorSesion } from "@/datos/sesion";
import { crearFuenteDatosMock } from "@/datos/mock";

const reemplazar = vi.fn();
let ruta = "/admin/users";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: reemplazar, back: vi.fn() }),
  usePathname: () => ruta,
}));

/** Opens a sample session (stores it where the sample data source reads it) and paints the frame. */
function renderizarConSesion(usuario: object, rutaActual: string) {
  ruta = rutaActual;
  sessionStorage.setItem("jah-sesion-demo", JSON.stringify(usuario));
  return render(
    <Proveedores>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <ProveedorSesion>
          <PanelLayout>
            <div data-testid="contenido-protegido">pantalla</div>
          </PanelLayout>
        </ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

const normal = { correo: "u@ejemplo.com", nombre: "Usuario", rol: "user", permisos: [] };
const invitador = {
  correo: "i@ejemplo.com",
  nombre: "Invitador",
  rol: "admin",
  permisos: ["invitations_send", "invitations_manage"],
};
const titular = {
  correo: "t@ejemplo.com",
  nombre: "Titular",
  rol: "owner",
  permisos: [
    "users_view",
    "users_manage",
    "moderation_view",
    "moderation_manage",
    "invitations_send",
    "invitations_manage",
  ],
};

beforeEach(() => {
  sessionStorage.clear();
  reemplazar.mockClear();
});

describe("marco del panel y permisos", () => {
  it("un usuario normal en una ruta de administración: no se monta la pantalla, no se muestra el menú de administración y vuelve a la bandeja", async () => {
    renderizarConSesion(normal, "/admin/users");
    await waitFor(() => expect(reemplazar).toHaveBeenCalledWith("/inbox"));
    expect(screen.queryByTestId("contenido-protegido")).not.toBeInTheDocument();
    expect(screen.queryByText("Administración")).not.toBeInTheDocument();
    expect(document.title).not.toMatch(/Usuarios/);
  });

  it("un usuario normal sí ve las pantallas normales, y su menú no contiene nada de administración", async () => {
    renderizarConSesion(normal, "/inbox");
    expect(await screen.findByTestId("contenido-protegido")).toBeInTheDocument();
    for (const nombre of ["Usuarios", "Invitaciones", "Moderación", "Administración"]) {
      expect(screen.queryByText(nombre, { exact: true })).not.toBeInTheDocument();
    }
  });

  it("un administrador solo con Invitaciones ve ÚNICAMENTE Invitaciones en el menú; en Usuarios o Moderación no se monta nada", async () => {
    const { unmount } = renderizarConSesion(invitador, "/admin/invitations");
    expect(await screen.findByTestId("contenido-protegido")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Invitaciones" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Usuarios" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Moderación/ })).not.toBeInTheDocument();
    unmount();
    renderizarConSesion(invitador, "/admin/moderation");
    await waitFor(() => expect(reemplazar).toHaveBeenCalledWith("/inbox"));
    expect(screen.queryByTestId("contenido-protegido")).not.toBeInTheDocument();
  });

  it("el titular ve todo el menú de administración", async () => {
    renderizarConSesion(titular, "/admin/users");
    expect(await screen.findByTestId("contenido-protegido")).toBeInTheDocument();
    for (const nombre of ["Usuarios", "Invitaciones", "Moderación"]) {
      expect(screen.getByRole("link", { name: new RegExp(nombre) })).toBeInTheDocument();
    }
  });
});
