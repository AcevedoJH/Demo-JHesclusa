"use client";

/**
 * Pantalla de acceso (iniciar sesión). Es la versión real de la maqueta: mismo aspecto.
 * De momento NO hay servidor: al enviar el formulario solo se muestra un aviso
 * (el acceso real llega con el backend; ver doc 25, fases FE-2 y FE-7).
 */
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { PistaDemo } from "@/componentes/estructura/PistaDemo";
import { useTexto } from "@/i18n/proveedor";

export default function PaginaLogin() {
  const t = useTexto();
  const avisar = useAviso();
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");

  // Envío del formulario: se evita la recarga de la página y se avisa de que es una simulación.
  function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    avisar(t("feLoginSoon"));
  }

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login">
        <form onSubmit={alEnviar}>
          <Marca />
          <h1 className="login-titulo">{t("loginTitle")}</h1>
          <p className="muted small login-sub">{t("loginSub")}</p>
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
            <Boton variante="primary" type="submit">
              {t("enter")}
            </Boton>
            <Boton onClick={() => avisar(t("feLoginSoon"))}>{t("passkeyLogin")}</Boton>
          </div>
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
