// Error states on screen: message according to the cause (no connection, expired session, server…),
// "Retry" button that recovers, and global reaction to 401 and a suspended account.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Invitaciones } from "@/componentes/administracion/Invitaciones";
import { Moderacion } from "@/componentes/administracion/Moderacion";
import { ProveedorModeracion } from "@/componentes/administracion/ProveedorModeracion";
import { Usuarios } from "@/componentes/administracion/Usuarios";
import { Cuenta } from "@/componentes/cuenta/Cuenta";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { Bandeja } from "@/componentes/panel/Bandeja";
import { Historial } from "@/componentes/panel/Historial";
import { ProveedorBandeja } from "@/componentes/panel/ProveedorBandeja";
import { Catalogo } from "@/componentes/servidores/Catalogo";
import { Servidores } from "@/componentes/servidores/Servidores";
import { TokensGateway } from "@/componentes/servidores/TokensGateway";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { ErrorFuente, type CodigoErrorFuente } from "@/datos/errores";
import {
  EVENTO_CUENTA_SUSPENDIDA,
  EVENTO_SESION_CADUCADA,
  avisarErrorGlobal,
} from "@/datos/eventosGlobales";
import { crearFuenteDatosMock } from "@/datos/mock";
import { ProveedorSesion } from "@/datos/sesion";
import { claveDeError } from "@/i18n/errores";
import { es } from "@/i18n/es";

// In tests there is no real Next.js router (the catalogue uses it when creating a server).
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const TITULAR = {
  correo: "titular@ejemplo.com",
  nombre: "Titular",
  rol: "owner",
  permisos: ["invitations", "moderation"],
};

/** Sample source in which ONE method fails (with the given error) until `arreglar()` is called. */
function fuenteConFallo(ruta: `${keyof FuenteDatos}.${string}`, codigo: CodigoErrorFuente) {
  const base = crearFuenteDatosMock(0);
  const [grupo, metodo] = ruta.split(".") as [keyof FuenteDatos, string];
  let roto = true;
  const original = (base[grupo] as unknown as Record<string, (...a: unknown[]) => unknown>)[
    metodo
  ]!;
  const fuente = {
    ...base,
    [grupo]: {
      ...(base[grupo] as object),
      [metodo]: (...args: unknown[]) =>
        roto ? Promise.reject(new ErrorFuente(codigo)) : original.apply(base[grupo], args),
    },
  } as FuenteDatos;
  return { fuente, arreglar: () => void (roto = false) };
}

function pintar(pantalla: ReactElement, fuente: FuenteDatos) {
  sessionStorage.setItem("jah-sesion-demo", JSON.stringify(TITULAR));
  return render(
    <Proveedores>
      <ProveedorDatos fuente={fuente}>
        <ProveedorSesion>
          <ProveedorBandeja>
            <ProveedorModeracion activo>{pantalla}</ProveedorModeracion>
          </ProveedorBandeja>
        </ProveedorSesion>
      </ProveedorDatos>
    </Proveedores>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("claveDeError", () => {
  it.each([
    ["no_autenticado", "errGenSession"],
    ["prohibido", "errGenForbidden"],
    ["sin_2fa", "errGen2fa"],
    ["no_existe", "errGenNotFound"],
    ["version", "errGenConflict"],
    ["estado", "errGenConflict"],
    ["demasiadas_peticiones", "errGenTooMany"],
    ["red", "errGenNetwork"],
    ["acceso_caducado", "errGenAccess"],
    ["servidor", "errGenServer"],
    ["respuesta_invalida", "errGenServer"],
    ["validacion", "errGeneric"],
  ] as const)("%s → %s", (codigo, clave) => {
    expect(claveDeError(new ErrorFuente(codigo))).toBe(clave);
  });
  it("un error que no es de la fuente usa el mensaje por defecto", () => {
    expect(claveDeError(new Error("x"))).toBe("errGeneric");
    expect(claveDeError(null, "errLoad")).toBe("errLoad");
  });
});

describe.each([
  [
    "Servidores",
    "servidores.listar",
    <Servidores key="a" />,
    /No se han podido cargar los servidores/,
  ],
  ["Tokens", "tokens.listar", <TokensGateway key="a" />, /No se han podido cargar los tokens/],
  [
    "Catálogo",
    "catalogo.listar",
    <Catalogo key="a" />,
    /No se han podido cargar las publicaciones/,
  ],
  ["Usuarios", "usuarios.listar", <Usuarios key="a" />, /No se pudieron cargar los usuarios/],
  [
    "Invitaciones",
    "invitaciones.listar",
    <Invitaciones key="a" />,
    /No se pudieron cargar las invitaciones/,
  ],
  ["Moderación", "moderacion.listar", <Moderacion key="a" />, /No se pudieron cargar los casos/],
  ["Bandeja", "bandeja.listar", <Bandeja key="a" />, /No se han podido cargar las publicaciones/],
  [
    "Historial",
    "bandeja.listar",
    <Historial key="a" />,
    /No se han podido cargar las publicaciones/,
  ],
  [
    "Cuenta",
    "cuenta.obtener",
    <Cuenta key="a" seccion="cuenta" />,
    /No se han podido cargar las publicaciones/,
  ],
] as const)("%s: fallo de carga", (_nombre, ruta, pantalla, textoPropio) => {
  it("sin conexión: dice la causa y «Reintentar» recupera la pantalla", async () => {
    const usuario = userEvent.setup();
    const { fuente, arreglar } = fuenteConFallo(ruta, "red");
    pintar(pantalla, fuente);
    expect(await screen.findByText(es.errGenNetwork)).toBeInTheDocument();
    arreglar();
    await usuario.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(screen.queryByText(es.errGenNetwork)).not.toBeInTheDocument());
  });

  it("sesión de Access caducada: lo dice y ofrece «Renovar acceso» (abre administración en otra pestaña)", async () => {
    const { fuente } = fuenteConFallo(ruta, "acceso_caducado");
    pintar(pantalla, fuente);
    expect(await screen.findByText(new RegExp(es.errGenAccess.slice(0, 30)))).toBeInTheDocument();
    const enlace = screen.getByRole("link", { name: es.renewAccess });
    expect(enlace).toHaveAttribute("href", "/admin/users");
    expect(enlace).toHaveAttribute("target", "_blank");
    expect(enlace).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("fallo sin causa general (validación): muestra el mensaje propio de la pantalla", async () => {
    const { fuente } = fuenteConFallo(ruta, "validacion");
    pintar(pantalla, fuente);
    expect(await screen.findByText(textoPropio)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("«no existe» en una pantalla entera: «en desarrollo», nunca «ya no existe»", async () => {
    const { fuente } = fuenteConFallo(ruta, "no_existe");
    pintar(pantalla, fuente);
    // Inbox and History with no server show the "Start here" guide (empty account), not "under construction".
    if (_nombre === "Bandeja" || _nombre === "Historial") {
      expect(await screen.findByTestId("empezar-aqui")).toHaveTextContent(es.empTitulo);
      expect(screen.queryByText(es.enDesarrolloTitulo)).not.toBeInTheDocument();
      return;
    }
    expect(await screen.findByTestId("en-desarrollo")).toHaveTextContent(es.enDesarrolloTitulo);
    expect(screen.queryByText(es.errGenNotFound)).not.toBeInTheDocument();
  });

  it("servidor caído: lo dice", async () => {
    const { fuente } = fuenteConFallo(ruta, "servidor");
    pintar(pantalla, fuente);
    expect(await screen.findByText(es.errGenServer)).toBeInTheDocument();
  });
});

describe("avisos de acciones que fallan", () => {
  it("revocar un token sin conexión avisa de la causa, no de un fallo genérico", async () => {
    const usuario = userEvent.setup();
    const { fuente } = fuenteConFallo("tokens.revocar", "red");
    pintar(<TokensGateway />, fuente);
    const revocar = (await screen.findAllByRole("button", { name: /Revocar/ }))[0]!;
    await usuario.click(revocar);
    const confirmar = screen.queryByRole("button", { name: /^Revocar$|Sí, revocar|Confirmar/ });
    if (confirmar && confirmar !== revocar) await usuario.click(confirmar);
    expect(await screen.findByText(es.errGenNetwork)).toBeInTheDocument();
  });
});

describe("errores globales", () => {
  it("avisarErrorGlobal solo emite para 401 y cuenta suspendida", () => {
    const caducada = vi.fn();
    const suspendida = vi.fn();
    window.addEventListener(EVENTO_SESION_CADUCADA, caducada);
    window.addEventListener(EVENTO_CUENTA_SUSPENDIDA, suspendida);
    avisarErrorGlobal(new ErrorFuente("red"));
    avisarErrorGlobal(new ErrorFuente("prohibido"));
    expect(caducada).not.toHaveBeenCalled();
    avisarErrorGlobal(new ErrorFuente("no_autenticado"));
    expect(caducada).toHaveBeenCalledTimes(1);
    avisarErrorGlobal(new ErrorFuente("cuenta_suspendida"));
    expect(suspendida).toHaveBeenCalledTimes(1);
    const bajaPendiente = vi.fn();
    window.addEventListener("jah:baja-pendiente", bajaPendiente);
    avisarErrorGlobal(new ErrorFuente("baja_pendiente"));
    expect(bajaPendiente).toHaveBeenCalledTimes(1);
    window.removeEventListener("jah:baja-pendiente", bajaPendiente);
    window.removeEventListener(EVENTO_SESION_CADUCADA, caducada);
    window.removeEventListener(EVENTO_CUENTA_SUSPENDIDA, suspendida);
  });

  it("una sesión caducada (401) deja la sesión local en «anónimo»", async () => {
    const { useSesion } = await import("@/datos/sesion");
    function Estado() {
      const { sesion } = useSesion();
      return <output aria-label="estado">{sesion.estado}</output>;
    }
    // No session of its own: the one in `Proveedores` itself is used, which is where `ErroresGlobales` listens.
    sessionStorage.setItem("jah-sesion-demo", JSON.stringify(TITULAR));
    render(
      <Proveedores fuente={crearFuenteDatosMock(0)}>
        <Estado />
      </Proveedores>,
    );
    await waitFor(() => expect(screen.getByLabelText("estado")).toHaveTextContent("autenticado"));
    act(() => avisarErrorGlobal(new ErrorFuente("no_autenticado")));
    await waitFor(() => expect(screen.getByLabelText("estado")).toHaveTextContent("anonimo"));
  });
});
