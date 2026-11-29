"use client";

/**
 * Pantalla de acceso (iniciar sesión). Es la versión real de la maqueta: mismo aspecto.
 * El acceso es SIMULADO (sin servidor): sirve cualquier correo con forma válida y una contraseña
 * no vacía. Cuando exista el backend, solo cambia la fuente de datos (datos/mock → API real).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useAviso } from "@/componentes/ui/Avisos";
import { AccesoSocial } from "@/componentes/estructura/AccesoSocial";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { PistaDemo } from "@/componentes/estructura/PistaDemo";
import { useSesion } from "@/datos/sesion";
import { useTexto } from "@/i18n/proveedor";

export default function PaginaLogin() {
  const t = useTexto();
  const avisar = useAviso();
  const router = useRouter();
  const { sesion, iniciar } = useSesion();
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState(false);
  const [enviando, setEnviando] = useState(false);

  // Si ya hay una sesión abierta, no tiene sentido ver el acceso: se va directamente a la bandeja.
  useEffect(() => {
    if (sesion.estado === "autenticado") router.replace("/inbox");
  }, [sesion.estado, router]);

  // Envío del formulario: se evita la recarga de la página y se intenta iniciar sesión.
  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    setError(false);
    setEnviando(true);
    const correcto = await iniciar(correo, clave);
    setEnviando(false);
    if (correcto) router.push("/inbox");
    else setError(true);
  }

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login">
        <form onSubmit={alEnviar} noValidate>
          <Marca />
          <h1 className="login-titulo">{t("loginTitle")}</h1>
          <p className="muted small login-sub">{t("loginSub")}</p>
          {error && <Alerta tipo="err">{t("loginError")}</Alerta>}
          <div className="form">
            <Campo
              etiqueta={t("email")}
              type="email"
              autoComplete="username"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
            />
            <Campo
              etiqueta={t("password")}
              type="password"
              autoComplete="current-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
            />
            <Boton variante="primary" type="submit" disabled={enviando}>
              {t("enter")}
            </Boton>
            <Boton onClick={() => avisar(t("passkeyT"))}>{t("passkeyLogin")}</Boton>
          </div>
          <AccesoSocial />
          <p className="muted small login-nota">{t("cfNote")}</p>
          <p className="small login-enlace">
            <Link href="/register">{t("goRegister")}</Link>
          </p>
          <PistaDemo />
        </form>
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
