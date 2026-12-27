// Tests of the sign-up and suspended-account screens (with the sample data source).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { Registro } from "@/componentes/pantallas/Registro";
import { EnlaceCambioCorreo } from "@/componentes/pantallas/EnlaceCambioCorreo";
import { OlvideClave } from "@/componentes/pantallas/OlvideClave";
import { RestablecerClave } from "@/componentes/pantallas/RestablecerClave";
import { VerificarCorreo } from "@/componentes/pantallas/VerificarCorreo";
import { Reactivar } from "@/componentes/pantallas/Reactivar";
import { CuentaSuspendida } from "@/componentes/pantallas/CuentaSuspendida";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos, type FuenteDatos } from "@/datos/fuente";
import { crearFuenteDatosMock } from "@/datos/mock";
import { INVITACION_DEMO } from "@/datos/mock/datosDemo";

// --- Simulation of Next.js navigation (in tests there is no real router) ---
const empujar = vi.fn();
const reemplazar = vi.fn();
let parametros = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: empujar, replace: reemplazar, back: vi.fn() }),
  useSearchParams: () => parametros,
}));

/** Wraps the screen with the providers and a sample data source without pauses. */
function renderizar(pantalla: ReactNode, fuente?: FuenteDatos) {
  const f = fuente ?? crearFuenteDatosMock(0);
  return render(
    <Proveedores>
      <ProveedorDatos fuente={f}>{pantalla}</ProveedorDatos>
    </Proveedores>,
  );
}

/** Fills in the sign-up form with valid data (changing what is indicated). */
async function rellenarRegistro(
  usuario: ReturnType<typeof userEvent.setup>,
  extra: { codigo?: string; nacimiento?: string } = {},
) {
  await usuario.type(
    screen.getByLabelText("Código de invitación"),
    extra.codigo ?? INVITACION_DEMO.codigo,
  );
  await usuario.type(screen.getByLabelText("Contraseña"), "Una-clave-muy-larga-1");
  await usuario.type(screen.getByLabelText("Repite la contraseña"), "Una-clave-muy-larga-1");
  await usuario.type(
    screen.getByLabelText("Fecha de nacimiento"),
    extra.nacimiento ?? "1990-01-01",
  );
  await usuario.type(screen.getByLabelText("Nombre completo"), "Ana López García");
  await usuario.type(screen.getByLabelText("Nombre de usuario"), "ana");
  await usuario.click(screen.getByLabelText(/Declaro que tengo 18 años/));
  await usuario.click(
    screen.getByLabelText(/Declaro que mi correo electrónico y mi nombre completo/),
  );
  await usuario.click(screen.getByLabelText(/He leído y acepto/));
}

beforeEach(() => {
  empujar.mockClear();
  parametros = new URLSearchParams();
});

describe("Enlaces del cambio de correo", () => {
  it("confirmar con el enlace bueno: lo dice, quita el token de la dirección y ofrece ir al acceso", async () => {
    parametros = new URLSearchParams({ t: INVITACION_DEMO.tokenCambioCorreo });
    const reemplazar = vi.spyOn(window.history, "replaceState");
    renderizar(<EnlaceCambioCorreo modo="confirmar" />);
    expect(await screen.findByText(/este es ahora el correo de tu cuenta/)).toBeInTheDocument();
    expect(reemplazar).toHaveBeenCalledWith(null, "", "/confirm-email-change");
    reemplazar.mockRestore();
  });

  it("revertir con el enlace bueno: avisa de cambiar la contraseña y enlaza a recuperarla", async () => {
    parametros = new URLSearchParams({ t: INVITACION_DEMO.tokenRevertirCorreo });
    renderizar(<EnlaceCambioCorreo modo="revertir" />);
    expect(await screen.findByText(/se ha devuelto el correo anterior/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "¿Has olvidado tu contraseña?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  it("un enlace que no vale, o sin token, da el mismo mensaje neutro; y el de confirmar no vale para revertir", async () => {
    parametros = new URLSearchParams();
    const { unmount } = renderizar(<EnlaceCambioCorreo modo="confirmar" />);
    expect(await screen.findByText(/no es válido, ha caducado o ya se usó/)).toBeInTheDocument();
    unmount();
    parametros = new URLSearchParams({ t: INVITACION_DEMO.tokenCambioCorreo });
    renderizar(<EnlaceCambioCorreo modo="revertir" />);
    expect(
      await screen.findByText(/no es válido, ha caducado \(valía 7 días\)/),
    ).toBeInTheDocument();
  });
});

describe("Enlace del correo de recuperación", () => {
  it("con el enlace bueno lo confirma y quita el token de la barra; con otro, el mensaje neutro", async () => {
    parametros = new URLSearchParams({ t: INVITACION_DEMO.tokenCorreoRecuperacion });
    const reemplazar = vi.spyOn(window.history, "replaceState");
    const { unmount } = renderizar(<EnlaceCambioCorreo modo="recuperacion" />);
    expect(await screen.findByText(/ya es el de recuperación de tu cuenta/)).toBeInTheDocument();
    expect(reemplazar).toHaveBeenCalledWith(null, "", "/confirm-recovery-email");
    reemplazar.mockRestore();
    unmount();
    parametros = new URLSearchParams({ t: INVITACION_DEMO.tokenCambioCorreo });
    renderizar(<EnlaceCambioCorreo modo="recuperacion" />);
    expect(await screen.findByText(/Este enlace no vale/)).toBeInTheDocument();
  });
});

describe("Recuperar la contraseña", () => {
  it("pedir el enlace da el mismo mensaje con cualquier correo", async () => {
    const usuario = userEvent.setup();
    renderizar(<OlvideClave />);
    await usuario.type(screen.getByLabelText("Correo electrónico"), "cualquiera@ejemplo.com");
    await usuario.click(screen.getByRole("button", { name: "Enviar el enlace" }));
    expect(await screen.findByText(/Si hay una cuenta con ese correo/)).toBeInTheDocument();
  });

  it("con el enlace bueno guarda la contraseña nueva y quita el token de la dirección", async () => {
    parametros = new URLSearchParams({ t: INVITACION_DEMO.tokenRecuperacion });
    const reemplazar = vi.spyOn(window.history, "replaceState");
    const usuario = userEvent.setup();
    renderizar(<RestablecerClave />);
    expect(reemplazar).toHaveBeenCalledWith(null, "", "/reset-password");
    await usuario.type(screen.getByLabelText("Contraseña nueva"), "Una-clave-muy-larga-1");
    await usuario.type(screen.getByLabelText("Repite la contraseña"), "Una-clave-muy-larga-1");
    await usuario.click(screen.getByRole("button", { name: "Guardar la contraseña" }));
    expect(await screen.findByText(/Contraseña cambiada y sesiones cerradas/)).toBeInTheDocument();
    reemplazar.mockRestore();
  });

  it("la casilla «Mantener abiertas mis sesiones» sale desmarcada y cambia el mensaje final", async () => {
    parametros = new URLSearchParams({ t: INVITACION_DEMO.tokenRecuperacion });
    const usuario = userEvent.setup();
    renderizar(<RestablecerClave />);
    const casilla = screen.getByLabelText(
      "Mantener abiertas mis sesiones en todos mis dispositivos",
    );
    expect(casilla).not.toBeChecked();
    await usuario.click(casilla);
    await usuario.type(screen.getByLabelText("Contraseña nueva"), "Una-clave-muy-larga-1");
    await usuario.type(screen.getByLabelText("Repite la contraseña"), "Una-clave-muy-larga-1");
    await usuario.click(screen.getByRole("button", { name: "Guardar la contraseña" }));
    expect(await screen.findByText(/Tus sesiones abiertas se mantienen/)).toBeInTheDocument();
  });

  it("contraseñas distintas o cortas no llegan al servidor", async () => {
    parametros = new URLSearchParams({ t: INVITACION_DEMO.tokenRecuperacion });
    const usuario = userEvent.setup();
    renderizar(<RestablecerClave />);
    await usuario.type(screen.getByLabelText("Contraseña nueva"), "Una-clave-muy-larga-1");
    await usuario.type(screen.getByLabelText("Repite la contraseña"), "otra-distinta-larga");
    await usuario.click(screen.getByRole("button", { name: "Guardar la contraseña" }));
    expect(await screen.findByText("Las dos contraseñas no coinciden.")).toBeInTheDocument();
  });

  it("dice qué falla de la contraseña: una sola cosa → esa; varias → el aviso general", async () => {
    parametros = new URLSearchParams({ t: INVITACION_DEMO.tokenRecuperacion });
    const usuario = userEvent.setup();
    renderizar(<RestablecerClave />);
    const nueva = screen.getByLabelText("Contraseña nueva");
    const guardar = () =>
      usuario.click(screen.getByRole("button", { name: "Guardar la contraseña" }));
    await usuario.type(nueva, "una-clave-larga-sin-mayuscula-1");
    await guardar();
    expect(
      await screen.findByText("La contraseña debe tener al menos una mayúscula."),
    ).toBeInTheDocument();
    await usuario.clear(nueva);
    await usuario.type(nueva, "Una-corta-1");
    await guardar();
    expect(
      await screen.findByText("La contraseña debe tener al menos 12 caracteres."),
    ).toBeInTheDocument();
    await usuario.clear(nueva);
    await usuario.type(nueva, "corta");
    await guardar();
    expect(
      await screen.findByText(/Revisa la contraseña: mínimo 12 caracteres/),
    ).toBeInTheDocument();
  });

  it("un enlace que no vale, o sin token, da el mismo mensaje y ofrece pedir otro", async () => {
    parametros = new URLSearchParams();
    const { unmount } = renderizar(<RestablecerClave />);
    expect(screen.getByText(/Falta el enlace del correo/)).toBeInTheDocument();
    unmount();
    parametros = new URLSearchParams({ t: "otro" });
    const usuario = userEvent.setup();
    renderizar(<RestablecerClave />);
    await usuario.type(screen.getByLabelText("Contraseña nueva"), "Una-clave-muy-larga-1");
    await usuario.type(screen.getByLabelText("Repite la contraseña"), "Una-clave-muy-larga-1");
    await usuario.click(screen.getByRole("button", { name: "Guardar la contraseña" }));
    expect(await screen.findByText(/no es válido, ha caducado o ya se usó/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "¿Has olvidado tu contraseña?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });
});

describe("Confirmar el correo", () => {
  it("con el enlace bueno confirma, quita el token de la dirección y ofrece ir al acceso", async () => {
    parametros = new URLSearchParams({ t: INVITACION_DEMO.tokenVerificacion });
    const reemplazar = vi.spyOn(window.history, "replaceState");
    renderizar(<VerificarCorreo />);
    expect(await screen.findByText(/Correo confirmado/)).toBeInTheDocument();
    expect(reemplazar).toHaveBeenCalledWith(null, "", "/verify-email");
    expect(screen.getByRole("link", { name: "Ir a iniciar sesión" })).toHaveAttribute(
      "href",
      "/login",
    );
    reemplazar.mockRestore();
  });

  it("con un enlace que no vale, o sin token, da el mismo mensaje neutro", async () => {
    parametros = new URLSearchParams({ t: "otro" });
    const { unmount } = renderizar(<VerificarCorreo />);
    expect(await screen.findByText(/no es válido, ha caducado o ya se usó/)).toBeInTheDocument();
    unmount();
    parametros = new URLSearchParams();
    renderizar(<VerificarCorreo />);
    expect(await screen.findByText(/no es válido, ha caducado o ya se usó/)).toBeInTheDocument();
  });
});

describe("Registro con proveedor (BE-15)", () => {
  it("en la beta cerrada no ofrece botones de proveedor: solo la línea informativa", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    renderizar(<Registro />, crearFuenteDatosMock(0));
    expect(
      await screen.findByText(/Podrás registrarte con Google, Microsoft o GitHub/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Continuar con Google/i })).toBeNull();
  });

  it("al volver del proveedor enseña el correo confirmado y, si coincide con la invitación, lo da por bueno", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    window.history.replaceState(null, "", "/register?social=google");
    const fuente = crearFuenteDatosMock(0);
    fuente.acceso.identidadSocial = async () => ({
      proveedor: "google",
      correo: INVITACION_DEMO.correo,
      correoVerificado: true,
    });
    renderizar(<Registro />, fuente);
    expect(await screen.findByText(/Has confirmado tu identidad con Google/)).toBeInTheDocument();
    window.history.replaceState(null, "", "/");
  });

  it("si el correo del proveedor NO es el de la invitación, avisa de que no se vinculará", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    window.history.replaceState(null, "", "/register?social=github");
    const fuente = crearFuenteDatosMock(0);
    fuente.acceso.identidadSocial = async () => ({
      proveedor: "github",
      correo: "otro@ejemplo.com",
      correoVerificado: true,
    });
    renderizar(<Registro />, fuente);
    expect(await screen.findByText(/no coincide con el de la invitación/)).toBeInTheDocument();
    window.history.replaceState(null, "", "/");
  });
});

describe("Registro", () => {
  it("con el enlace de invitación, el correo queda fijado y no editable", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    renderizar(<Registro />);
    const correo = screen.getByLabelText("Correo electrónico");
    await waitFor(() => expect(correo).toHaveValue(INVITACION_DEMO.correo));
    expect(correo).toHaveAttribute("readonly");
  });

  it("sin enlace, explica que hace falta y no permite registrarse", async () => {
    const usuario = userEvent.setup();
    renderizar(<Registro />);
    expect(screen.getByText(/necesitas el enlace de invitación/i)).toBeInTheDocument();
    await usuario.type(screen.getByLabelText("Correo electrónico"), INVITACION_DEMO.correo);
    await rellenarRegistro(usuario);
    await usuario.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invitación o código no válidos");
    expect(empujar).not.toHaveBeenCalled();
  });

  it("un código incorrecto da el mensaje neutro y los intentos restantes", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    const usuario = userEvent.setup();
    renderizar(<Registro />);
    await waitFor(() =>
      expect(screen.getByLabelText("Correo electrónico")).toHaveValue(INVITACION_DEMO.correo),
    );
    await rellenarRegistro(usuario, { codigo: "JAH-MALO" });
    await usuario.click(screen.getByRole("button", { name: "Crear cuenta" }));
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("Invitación o código no válidos");
    expect(alerta).toHaveTextContent("Intentos restantes: 4");
  });

  it("un menor de 18 años es rechazado sin llegar al servidor", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    const usuario = userEvent.setup();
    const fuente = crearFuenteDatosMock(0);
    const espia = vi.spyOn(fuente.acceso, "registrar");
    renderizar(<Registro />, fuente);
    await waitFor(() =>
      expect(screen.getByLabelText("Correo electrónico")).toHaveValue(INVITACION_DEMO.correo),
    );
    const hoy = new Date();
    await rellenarRegistro(usuario, { nacimiento: `${hoy.getFullYear() - 10}-01-01` });
    await usuario.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("solo para mayores de 18 años");
    expect(espia).not.toHaveBeenCalled();
  });

  it("las casillas no vienen premarcadas y son obligatorias", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    const usuario = userEvent.setup();
    renderizar(<Registro />);
    expect(screen.getByLabelText(/Declaro que tengo 18 años/)).not.toBeChecked();
    expect(screen.getByLabelText(/He leído y acepto/)).not.toBeChecked();
    expect(
      screen.getByLabelText(/Declaro que mi correo electrónico y mi nombre completo/),
    ).not.toBeChecked();
    await waitFor(() =>
      expect(screen.getByLabelText("Correo electrónico")).toHaveValue(INVITACION_DEMO.correo),
    );
    await usuario.type(screen.getByLabelText("Código de invitación"), INVITACION_DEMO.codigo);
    await usuario.type(screen.getByLabelText("Contraseña"), "Una-clave-muy-larga-1");
    await usuario.type(screen.getByLabelText("Repite la contraseña"), "Una-clave-muy-larga-1");
    await usuario.type(screen.getByLabelText("Fecha de nacimiento"), "1990-01-01");
    await usuario.type(screen.getByLabelText("Nombre completo"), "Ana López García");
    await usuario.type(screen.getByLabelText("Nombre de usuario"), "ana");
    await usuario.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Debes marcar la declaración");
  });

  it("con todo correcto crea la cuenta y vuelve al acceso", async () => {
    parametros = new URLSearchParams({ i: INVITACION_DEMO.token });
    const usuario = userEvent.setup();
    renderizar(<Registro />);
    await waitFor(() =>
      expect(screen.getByLabelText("Correo electrónico")).toHaveValue(INVITACION_DEMO.correo),
    );
    await rellenarRegistro(usuario);
    await usuario.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await waitFor(() => expect(empujar).toHaveBeenCalledWith("/login"));
  });
});

describe("CuentaSuspendida", () => {
  it("una suspensión habla de suspensión TEMPORAL, con su motivo y que decidió una persona", async () => {
    parametros = new URLSearchParams({ estado: "suspended" });
    renderizar(<CuentaSuspendida />);
    expect(
      await screen.findByRole("heading", { name: "Cuenta suspendida temporalmente" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Cuenta bloqueada")).not.toBeInTheDocument();
    // Reason (DSA art. 17): category, explanation, who decided and how to appeal.
    expect(screen.getByText(/Datos personales de terceros/)).toBeInTheDocument();
    expect(screen.getByText(/Hemos comprobado contenido con datos personales/)).toBeInTheDocument();
    expect(screen.getByText(/Decisión tomada por una persona/)).toBeInTheDocument();
    expect(screen.getByText(/dura hasta que una persona termine la revisión/)).toBeInTheDocument();
    expect(screen.getByText(/Tienes derecho a reclamar/)).toBeInTheDocument();
  });

  it("un bloqueo lo dice con claridad y no promete una revisión sin fecha de fin", async () => {
    parametros = new URLSearchParams({ estado: "blocked" });
    renderizar(<CuentaSuspendida />);
    expect(await screen.findByRole("heading", { name: "Cuenta bloqueada" })).toBeInTheDocument();
    expect(screen.getByText(/Estafa \/ phishing/)).toBeInTheDocument();
    expect(screen.queryByText(/dura hasta que una persona termine/)).not.toBeInTheDocument();
  });

  it("no pide correo de contacto: otro medio se pide en el propio texto de la declaración", async () => {
    parametros = new URLSearchParams({ estado: "suspended" });
    renderizar(<CuentaSuspendida />);
    await screen.findByRole("heading", { name: "Cuenta suspendida temporalmente" });
    expect(screen.queryByLabelText("Correo de contacto")).not.toBeInTheDocument();
    expect(screen.getByText(/escríbelo aquí y pídelo expresamente/)).toBeInTheDocument();
  });

  it("exige escribir la declaración antes de enviarla y luego confirma", async () => {
    parametros = new URLSearchParams({ estado: "suspended" });
    const usuario = userEvent.setup();
    renderizar(<CuentaSuspendida />);
    await screen.findByRole("heading", { name: "Cuenta suspendida temporalmente" });
    await usuario.click(screen.getByRole("button", { name: "Enviar a revisión humana" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Escribe tu declaración");
    await usuario.type(
      screen.getByLabelText("Tu declaración"),
      "Fue un error mío: esa imagen era de mi negocio.",
    );
    await usuario.click(screen.getByRole("button", { name: "Enviar a revisión humana" }));
    expect(await screen.findByText(/Hemos recibido tu declaración/)).toBeInTheDocument();
  });

  it("una declaración demasiado corta no la acepta el servidor", async () => {
    parametros = new URLSearchParams({ estado: "suspended" });
    const usuario = userEvent.setup();
    renderizar(<CuentaSuspendida />);
    await screen.findByRole("heading", { name: "Cuenta suspendida temporalmente" });
    await usuario.type(screen.getByLabelText("Tu declaración"), "Fue un error.");
    await usuario.click(screen.getByRole("button", { name: "Enviar a revisión humana" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("entre 20 y 2000 caracteres");
  });
});

describe("Reactivar (baja programada)", () => {
  it("ofrece reactivar o seguir con la baja; salir cierra la sesión y lleva al acceso", async () => {
    const fuente = crearFuenteDatosMock(0);
    await fuente.cuenta.programarBaja("cualquiera");
    reemplazar.mockClear();
    renderizar(<Reactivar />, fuente);
    expect(
      await screen.findByRole("heading", { name: "Tu cuenta está pendiente de baja" }),
    ).toBeInTheDocument();
    // The title appears at once; the buttons, when the page arrives (on a slow machine it takes longer).
    expect(await screen.findByRole("button", { name: "Reactivar cuenta" })).toBeInTheDocument();
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Seguir con la baja y salir" }));
    await waitFor(() => expect(reemplazar).toHaveBeenCalledWith("/login"));
    // The deletion is still scheduled.
    expect((await fuente.cuenta.obtener()).bajaProgramadaPara).not.toBeNull();
  });

  it("sin baja pendiente no hay nada que decidir: va al panel", async () => {
    reemplazar.mockClear();
    renderizar(<Reactivar />);
    await waitFor(() => expect(reemplazar).toHaveBeenCalledWith("/inbox"));
  });
});
