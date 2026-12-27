"use client";

/**
 * Windows of "Settings → My account" and "Privacy and data". Each one asks for what the action needs:
 *  - changing the email and the password, and disabling 2FA or deleting the account, require the PASSWORD
 *    (re-authentication: nobody with a session open on someone else's computer can do it without it),
 *  - enabling 2FA is confirmed with a 6-digit code and shows the 10 recovery codes
 *    ONLY once.
 * Each window lives inside a Modal: on closing, its state (and what was typed) is discarded.
 */
import { claveDeError } from "@/i18n/errores";
import QRCode from "qrcode";
import { useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import { Modal } from "@/componentes/ui/Modal";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import type { EstadoCuenta, ModoSesionesClave } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";
import { correoValido, errorDeClave } from "@/lib/validaciones";
import { AyudaClave } from "@/componentes/ui/AyudaClave";

interface BaseProps {
  abierto: boolean;
  onCerrar: () => void;
  /** Called with the account's already updated state. */
  onCambio: (estado: EstadoCuenta) => void;
}

/** The usual buttons: cancel and the main action (disabled while sending). */
function Acciones({
  onCerrar,
  textoAccion,
  enviando,
  deshabilitado = false,
  peligro = false,
}: {
  onCerrar: () => void;
  textoAccion: string;
  enviando: boolean;
  deshabilitado?: boolean;
  peligro?: boolean;
}) {
  const t = useTexto();
  return (
    <div className="actions" style={{ border: 0, marginTop: 12 }}>
      <Boton type="button" onClick={onCerrar}>
        {t("cancel")}
      </Boton>
      <Boton
        variante={peligro ? "danger" : "primary"}
        type="submit"
        alFinal
        disabled={enviando || deshabilitado}
      >
        {textoAccion}
      </Boton>
    </div>
  );
}

/** Runs a server action with the "sending" control and common errors. */
function useEnvio() {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<ClaveTexto | null>(null);
  async function enviar(accion: () => Promise<void>, traducir: (e: ErrorFuente) => ClaveTexto) {
    setError(null);
    setEnviando(true);
    try {
      await accion();
    } catch (err) {
      setError(err instanceof ErrorFuente ? traducir(err) : claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }
  return { enviando, error, setError, enviar };
}

/* ------------------------------------------------------------------ */
/* Change the email */
/* ------------------------------------------------------------------ */

function FormularioCorreo({ onCerrar, onCambio }: Omit<BaseProps, "abierto">) {
  const t = useTexto();
  const datos = useDatos();
  const [nuevo, setNuevo] = useState("");
  const [clave, setClave] = useState("");
  const [enviado, setEnviado] = useState(false);
  const { enviando, error, setError, enviar } = useEnvio();

  function guardar(e: FormEvent) {
    e.preventDefault();
    if (!correoValido(nuevo)) return setError("errEmailBad");
    void enviar(
      async () => {
        onCambio(await datos.cuenta.cambiarCorreo(nuevo, clave));
        setEnviado(true);
      },
      (err) =>
        err.codigo === "clave"
          ? "errPwWrong"
          : err.codigo === "validacion"
            ? "errEmailBad"
            : claveDeError(err),
    );
  }

  if (enviado) {
    return (
      <>
        <Alerta tipo="ok">{t("accEmailSent")}</Alerta>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton variante="primary" alFinal onClick={onCerrar}>
            {t("invClose")}
          </Boton>
        </div>
      </>
    );
  }
  return (
    <form onSubmit={guardar} noValidate>
      <div className="form">
        <Campo
          etiqueta={t("accNewEmail")}
          type="email"
          autoComplete="off"
          value={nuevo}
          onChange={(e) => setNuevo(e.target.value)}
        />
        <Campo
          etiqueta={t("password")}
          type="password"
          autoComplete="current-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
        {error && <Alerta tipo="err">{t(error)}</Alerta>}
      </div>
      <Acciones
        onCerrar={onCerrar}
        textoAccion={t("accEmailSend")}
        enviando={enviando}
        deshabilitado={clave === ""}
      />
    </form>
  );
}

export function ModalCorreo({ abierto, ...resto }: BaseProps) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("accEmailTitle")} onCerrar={resto.onCerrar}>
      <FormularioCorreo {...resto} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Recovery email (optional) */
/* ------------------------------------------------------------------ */

function FormularioRecuperacion({
  onCerrar,
  onCambio,
  actual,
}: Omit<BaseProps, "abierto"> & { actual: string | null }) {
  const t = useTexto();
  const datos = useDatos();
  const [nuevo, setNuevo] = useState("");
  const [resultado, setResultado] = useState<"enviado" | "guardado" | null>(null);
  // Changing one that already exists asks for a second confirmation; setting it for the first time, not.
  const [seguro, setSeguro] = useState(false);
  const { enviando, error, setError, enviar } = useEnvio();

  function guardar(e: FormEvent) {
    e.preventDefault();
    if (!correoValido(nuevo)) return setError("errEmailBad");
    if (actual !== null && !seguro) return setSeguro(true);
    void enviar(
      async () => {
        const estado = await datos.cuenta.ponerCorreoRecuperacion(nuevo.trim());
        onCambio(estado);
        setResultado(estado.correoRecuperacionVerificado ? "guardado" : "enviado");
      },
      (err) => (err.codigo === "validacion" ? "errEmailBad" : claveDeError(err)),
    );
  }

  if (resultado) {
    return (
      <>
        <Alerta tipo="ok">{t(resultado === "guardado" ? "recSaved" : "recSent")}</Alerta>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton variante="primary" alFinal onClick={onCerrar}>
            {t("invClose")}
          </Boton>
        </div>
      </>
    );
  }
  if (seguro) {
    return (
      <form onSubmit={guardar} noValidate>
        <p className="small" data-testid="rec-seguro">
          {t("recChangeSure", { correo: nuevo.trim() })}
        </p>
        {error && <Alerta tipo="err">{t(error)}</Alerta>}
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton type="button" onClick={() => setSeguro(false)}>
            {t("recBack")}
          </Boton>
          <Boton variante="primary" type="submit" alFinal disabled={enviando}>
            {t("recChangeYes")}
          </Boton>
        </div>
      </form>
    );
  }
  return (
    <form onSubmit={guardar} noValidate>
      <p className="small">{t("recIntro")}</p>
      <div className="form">
        <Campo
          etiqueta={t("recNew")}
          type="email"
          autoComplete="off"
          value={nuevo}
          onChange={(e) => setNuevo(e.target.value)}
        />
        {error && <Alerta tipo="err">{t(error)}</Alerta>}
      </div>
      <Acciones
        onCerrar={onCerrar}
        textoAccion={t("recSave")}
        enviando={enviando}
        deshabilitado={nuevo.trim() === ""}
      />
    </form>
  );
}

export function ModalRecuperacion({
  abierto,
  actual,
  ...resto
}: BaseProps & { actual: string | null }) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("recModalTitle")} onCerrar={resto.onCerrar}>
      <FormularioRecuperacion {...resto} actual={actual} />
    </Modal>
  );
}

function FormularioQuitarRecuperacion({ onCerrar, onCambio }: Omit<BaseProps, "abierto">) {
  const t = useTexto();
  const datos = useDatos();
  const { enviando, error, enviar } = useEnvio();

  // This very dialog is the confirmation ("sure?"): no password or second step is needed.
  function quitar(e: FormEvent) {
    e.preventDefault();
    void enviar(
      async () => {
        onCambio(await datos.cuenta.quitarCorreoRecuperacion());
        onCerrar();
      },
      (err) => claveDeError(err),
    );
  }

  return (
    <form onSubmit={quitar} noValidate>
      <p className="small">{t("recRemoveText")}</p>
      {error && <Alerta tipo="err">{t(error)}</Alerta>}
      <Acciones
        onCerrar={onCerrar}
        textoAccion={t("recRemoveConfirm")}
        enviando={enviando}
        peligro
      />
    </form>
  );
}

export function ModalQuitarRecuperacion({ abierto, ...resto }: BaseProps) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("recRemoveTitle")} onCerrar={resto.onCerrar}>
      <FormularioQuitarRecuperacion {...resto} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Change the password */
/* ------------------------------------------------------------------ */

function FormularioClave({ onCerrar, onCambio }: Omit<BaseProps, "abierto">) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  // By default: ALL sessions are closed (this one too) and the person must sign in again. If the person chose another
  // option in My account → Security, that one comes ticked (it can always be changed here).
  const [sesiones, setSesiones] = useState<ModoSesionesClave>("all");
  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setSesiones(a.seguridad.sesionesAlCambiarClave))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);
  const { caducar } = useSesion();
  const { enviando, error, setError, enviar } = useEnvio();

  function guardar(e: FormEvent) {
    e.preventDefault();
    const errClave = errorDeClave(nueva);
    if (errClave) return setError(errClave);
    if (nueva === actual) return setError("errPwSame");
    void enviar(
      async () => {
        const estado = await datos.cuenta.cambiarClave(actual, nueva, sesiones);
        if (estado) {
          onCambio(estado);
          avisar(t("pwChanged"));
          onCerrar();
        } else {
          // All sessions closed: the interface returns to sign-in.
          avisar(t("pwChangedRelogin"));
          caducar();
        }
      },
      (err) =>
        err.codigo === "clave"
          ? "errPwWrong"
          : err.codigo === "validacion"
            ? "errPwShort"
            : claveDeError(err),
    );
  }

  return (
    <form onSubmit={guardar} noValidate>
      <div className="form">
        <Campo
          etiqueta={t("pwCurrent")}
          type="password"
          autoComplete="current-password"
          value={actual}
          onChange={(e) => setActual(e.target.value)}
        />
        <Campo
          etiqueta={t("pwNew")}
          type="password"
          autoComplete="new-password"
          ayuda={<AyudaClave clave={nueva} />}
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
        />
        <div className="field field-zona">
          <label htmlFor="pw-sesiones">{t("pwSessLbl")}</label>
          <select
            id="pw-sesiones"
            value={sesiones}
            onChange={(e) => setSesiones(e.target.value as ModoSesionesClave)}
          >
            <option value="all">{t("pwSessAll")}</option>
            <option value="others">{t("pwSessOthers")}</option>
            <option value="none">{t("pwSessNone")}</option>
          </select>
        </div>
        <p className="muted small">{t("pwSessHint")}</p>
        {error && <Alerta tipo="err">{t(error)}</Alerta>}
      </div>
      <Acciones
        onCerrar={onCerrar}
        textoAccion={t("chgPw")}
        enviando={enviando}
        deshabilitado={actual === "" || nueva === ""}
      />
    </form>
  );
}

export function ModalClave({ abierto, ...resto }: BaseProps) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("chgPw")} onCerrar={resto.onCerrar}>
      <FormularioClave {...resto} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Enable two-step verification */
/* ------------------------------------------------------------------ */

function FormularioDosFactores({
  onCerrar,
  onCambio,
  soloApp = false,
}: Omit<BaseProps, "abierto"> & { soloApp?: boolean }) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // First the password is asked (re-authentication); with it the server hands over the key to
  // enter in the authenticator app.
  const { sesion } = useSesion();
  // The owner and delegates can only use the app (email is a weaker factor); the rest choose.
  const puedeCorreo = !soloApp && sesion.estado === "autenticado" && sesion.usuario.rol === "user";
  const [metodo, setMetodo] = useState<"app" | "correo" | null>(puedeCorreo ? null : "app");
  const [clave, setClave] = useState("");
  const [secreto, setSecreto] = useState<string | null>(null);
  // With the "email" method: the first code was already sent and the person is expected to type it.
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  // QR image (drawn in the browser from the otpauth address; the secret does not leave here).
  const [uri, setUri] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  // Recovery codes: shown ONCE, at the end.
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const { enviando, error, enviar } = useEnvio();

  function empezar(e: FormEvent) {
    e.preventDefault();
    void enviar(
      async () => {
        if (metodo === "correo") {
          await datos.cuenta.iniciarDosFactoresCorreo(clave);
          setCodigoEnviado(true);
          return;
        }
        const inicio = await datos.cuenta.iniciarDosFactores(clave);
        setUri(inicio.uriOtpauth ?? null);
        setSecreto(inicio.secreto);
      },
      (err) => (err.codigo === "clave" ? "errPwWrong" : claveDeError(err)),
    );
  }

  useEffect(() => {
    if (uri === null) return;
    let vigente = true;
    QRCode.toDataURL(uri, { margin: 1, width: 220 })
      .then((img) => vigente && setQr(img))
      .catch(() => vigente && setQr(null)); // without the QR the typed key remains
    return () => {
      vigente = false;
    };
  }, [uri]);

  function verificar(e: FormEvent) {
    e.preventDefault();
    void enviar(
      async () => {
        if (metodo === "correo") {
          onCambio(await datos.cuenta.confirmarDosFactoresCorreo(codigo));
          avisar(t("tfaDone"));
          onCerrar();
          return;
        }
        const r = await datos.cuenta.confirmarDosFactores(codigo);
        onCambio(r.estado);
        setCodigos(r.codigosRecuperacion);
        avisar(t("tfaDone"));
      },
      () => "tfaBad",
    );
  }

  async function copiar() {
    if (codigos === null) return;
    avisar(t((await copiarAlPortapapeles(codigos.join("\n"))) ? "tfaCodesCopied" : "errGeneric"));
  }

  if (codigos !== null) {
    return (
      <>
        <h3>{t("tfaCodesTitle")}</h3>
        <Alerta tipo="warn">{t("tfaCodesWarn")}</Alerta>
        <ul
          className="mono"
          style={{ columns: 2, listStyle: "none", padding: 0 }}
          data-testid="codigos-recuperacion"
        >
          {codigos.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton onClick={copiar}>{t("tfaCodesCopy")}</Boton>
          <Boton variante="primary" alFinal onClick={onCerrar}>
            {t("invClose")}
          </Boton>
        </div>
      </>
    );
  }

  // Step 0 (regular users only): choose how to receive the code.
  if (metodo === null) {
    return (
      <div>
        <p className="small">{t("tfaChoose")}</p>
        <div className="form">
          <Boton variante="primary" onClick={() => setMetodo("app")}>
            {t("tfaChooseApp")}
          </Boton>
          <p className="small muted" style={{ margin: 0 }}>
            {t("tfaChooseAppHint")}
          </p>
          <Boton onClick={() => setMetodo("correo")}>{t("tfaChooseMail")}</Boton>
          <p className="small muted" style={{ margin: 0 }}>
            {t("tfaChooseMailHint")}
          </p>
        </div>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton onClick={onCerrar}>{t("cancel")}</Boton>
        </div>
      </div>
    );
  }

  // By email, code already sent: it only remains to type it.
  if (metodo === "correo" && codigoEnviado) {
    return (
      <form onSubmit={verificar} noValidate>
        <p className="small">{t("tfaMailSent")}</p>
        <div className="form">
          <Campo
            etiqueta={t("tfaCode")}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
          />
          {error && <Alerta tipo="err">{t(error)}</Alerta>}
        </div>
        <Acciones
          onCerrar={onCerrar}
          textoAccion={t("tfaVerify")}
          enviando={enviando}
          deshabilitado={codigo.length !== 6}
        />
      </form>
    );
  }

  // Step 1: the password. No key is shown until it is correct.
  if (secreto === null) {
    return (
      <form onSubmit={empezar} noValidate>
        <p className="small">{t("tfaPwHint")}</p>
        <div className="form">
          <Campo
            etiqueta={t("password")}
            type="password"
            autoComplete="current-password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
          {error && <Alerta tipo="err">{t(error)}</Alerta>}
        </div>
        <Acciones
          onCerrar={onCerrar}
          textoAccion={t("tfaPwNext")}
          enviando={enviando}
          deshabilitado={clave.length === 0}
        />
      </form>
    );
  }

  return (
    <form onSubmit={verificar} noValidate>
      <p className="small">{t("tfaStep1")}</p>
      {qr !== null && (
        // eslint-disable-next-line @next/next/no-img-element -- imagen generada en local (data URL)
        <img
          src={qr}
          alt={t("tfaQrAlt")}
          width={220}
          height={220}
          style={{ display: "block", margin: "8px auto", background: "#fff" }}
          data-testid="qr-2fa"
        />
      )}
      <p className="small" style={{ textAlign: "center" }}>
        {t("tfaOrKey")}
      </p>
      <p
        className="mono"
        style={{ fontSize: "1.2em", textAlign: "center" }}
        data-testid="clave-2fa"
      >
        {secreto}
      </p>
      <div className="form">
        <Campo
          etiqueta={t("tfaCode")}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
        />
        {error && <Alerta tipo="err">{t(error)}</Alerta>}
      </div>
      <Acciones
        onCerrar={onCerrar}
        textoAccion={t("tfaVerify")}
        enviando={enviando}
        deshabilitado={codigo.length !== 6}
      />
    </form>
  );
}

export function ModalDosFactores({
  abierto,
  soloApp,
  ...resto
}: BaseProps & { soloApp?: boolean }) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("tfaTitle")} onCerrar={resto.onCerrar}>
      <FormularioDosFactores {...resto} soloApp={soloApp} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Disable two-step verification */
/* ------------------------------------------------------------------ */

function FormularioDesactivar({ onCerrar, onCambio }: Omit<BaseProps, "abierto">) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const [clave, setClave] = useState("");
  const { enviando, error, enviar } = useEnvio();

  function desactivar(e: FormEvent) {
    e.preventDefault();
    void enviar(
      async () => {
        onCambio(await datos.cuenta.desactivarDosFactores(clave));
        avisar(t("tfaOffDone"));
        onCerrar();
      },
      (err) =>
        err.codigo === "clave"
          ? "errPwWrong"
          : err.codigo === "validacion"
            ? "acc2faRequired"
            : claveDeError(err),
    );
  }

  return (
    <form onSubmit={desactivar} noValidate>
      <p className="small">{t("tfaOffText")}</p>
      <div className="form">
        <Campo
          etiqueta={t("password")}
          type="password"
          autoComplete="current-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
        {error && <Alerta tipo="err">{t(error)}</Alerta>}
      </div>
      <Acciones
        onCerrar={onCerrar}
        textoAccion={t("acc2faDisable")}
        enviando={enviando}
        deshabilitado={clave === ""}
        peligro
      />
    </form>
  );
}

export function ModalDesactivar2FA({ abierto, ...resto }: BaseProps) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("tfaOffTitle")} onCerrar={resto.onCerrar}>
      <FormularioDesactivar {...resto} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Delete the account (deletion with 14 days of grace) */
/* ------------------------------------------------------------------ */

function FormularioBorrar({ onCerrar, onCambio }: Omit<BaseProps, "abierto">) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const [entiende, setEntiende] = useState(false);
  const [clave, setClave] = useState("");
  const { enviando, error, enviar } = useEnvio();

  function programar(e: FormEvent) {
    e.preventDefault();
    void enviar(
      async () => {
        onCambio(await datos.cuenta.programarBaja(clave));
        avisar(t("delToast"));
        onCerrar();
      },
      (err) =>
        err.codigo === "clave"
          ? "delPwWrong"
          : err.codigo === "baja_no_disponible"
            ? "delPenalty"
            : claveDeError(err),
    );
  }

  return (
    <form onSubmit={programar} noValidate>
      <p className="small">{t("delText")}</p>
      <div className="form">
        {/* The confirm button stays disabled until the checkbox is ticked (never pre-ticked) and the password is typed. */}
        <Casilla checked={entiende} onChange={(e) => setEntiende(e.target.checked)}>
          {t("delCheck")}
        </Casilla>
        <Campo
          etiqueta={t("password")}
          type="password"
          autoComplete="current-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
        {error && <Alerta tipo="err">{t(error)}</Alerta>}
      </div>
      <Acciones
        onCerrar={onCerrar}
        textoAccion={t("delConfirm")}
        enviando={enviando}
        deshabilitado={!entiende || clave === ""}
        peligro
      />
    </form>
  );
}

export function ModalBorrarCuenta({ abierto, ...resto }: BaseProps) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("delTitle")} onCerrar={resto.onCerrar}>
      <FormularioBorrar {...resto} />
    </Modal>
  );
}
