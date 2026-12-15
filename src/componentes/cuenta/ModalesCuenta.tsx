"use client";

/**
 * Ventanas de «Ajustes → Mi cuenta» y «Privacidad y datos» (doc 20 §3). Cada una pide lo que la acción necesita:
 *  - cambiar el correo y la contraseña, y desactivar el 2FA o borrar la cuenta, exigen la CONTRASEÑA
 *    (reautenticación: nadie con una sesión abierta en un ordenador ajeno puede hacerlo sin ella),
 *  - activar el 2FA se confirma con un código de 6 dígitos y muestra los 10 códigos de recuperación
 *    UNA sola vez.
 * Cada ventana vive dentro de un Modal: al cerrarse, su estado (y lo escrito) se descarta.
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
import { claveValida, correoValido } from "@/lib/validaciones";

interface BaseProps {
  abierto: boolean;
  onCerrar: () => void;
  /** Se llama con el estado de la cuenta ya actualizado. */
  onCambio: (estado: EstadoCuenta) => void;
}

/** Botones de siempre: cancelar y la acción principal (la deshabilita mientras se envía). */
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

/** Ejecuta una acción del servidor con el control de «enviando» y de errores comunes. */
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
/* Cambiar el correo                                                   */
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
/* Correo de recuperación (opcional)                                   */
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
  // Cambiar uno que ya existe pide una segunda confirmación; ponerlo por primera vez, no.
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

  // Este mismo cuadro es la confirmación («¿seguro?»): no hace falta contraseña ni segundo paso.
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
/* Cambiar la contraseña                                               */
/* ------------------------------------------------------------------ */

function FormularioClave({ onCerrar, onCambio }: Omit<BaseProps, "abierto">) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  // Por defecto: se cierran TODAS las sesiones (también esta) y hay que volver a entrar. Si la persona eligió otra
  // opción en Mi cuenta → Seguridad, sale marcada esa (siempre se puede cambiar aquí).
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
    if (!claveValida(nueva) || nueva === actual) return setError("errPwShort");
    void enviar(
      async () => {
        const estado = await datos.cuenta.cambiarClave(actual, nueva, sesiones);
        if (estado) {
          onCambio(estado);
          avisar(t("pwChanged"));
          onCerrar();
        } else {
          // Todas las sesiones cerradas: la interfaz vuelve al acceso.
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
          ayuda={t("pwNewHint")}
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
/* Activar la verificación en dos pasos                                */
/* ------------------------------------------------------------------ */

function FormularioDosFactores({
  onCerrar,
  onCambio,
  soloApp = false,
}: Omit<BaseProps, "abierto"> & { soloApp?: boolean }) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // Primero se pide la contraseña (reautenticación); con ella el servidor entrega la clave que se
  // introduce en la aplicación de autenticación.
  const { sesion } = useSesion();
  // Titular y delegados solo pueden usar la aplicación (el correo es un factor más débil); el resto elige.
  const puedeCorreo = !soloApp && sesion.estado === "autenticado" && sesion.usuario.rol === "user";
  const [metodo, setMetodo] = useState<"app" | "correo" | null>(puedeCorreo ? null : "app");
  const [clave, setClave] = useState("");
  const [secreto, setSecreto] = useState<string | null>(null);
  // Con el método «correo»: ya se mandó el primer código y se espera que lo escriba.
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  // Imagen del QR (se dibuja en el navegador a partir de la dirección otpauth; el secreto no sale de aquí).
  const [uri, setUri] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  // Códigos de recuperación: se muestran UNA vez, al terminar.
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
      .catch(() => vigente && setQr(null)); // sin QR queda la clave escrita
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

  // Paso 0 (solo usuarios normales): elegir cómo recibir el código.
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

  // Por correo, ya enviado el código: solo falta escribirlo.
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

  // Paso 1: la contraseña. Hasta que no es correcta no se muestra ninguna clave.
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
/* Desactivar la verificación en dos pasos                             */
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
/* Borrar la cuenta (baja con 14 días de gracia)                       */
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
        {/* El botón de confirmar sigue desactivado hasta marcar la casilla (nunca premarcada) y escribir la contraseña. */}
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
