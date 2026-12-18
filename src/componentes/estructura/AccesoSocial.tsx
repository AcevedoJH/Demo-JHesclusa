"use client";

/**
 * Buttons to sign in with another provider's account (Google, Microsoft or GitHub) and the legal
 * notice that accompanies them. Apple is left out for now: it requires a paid
 * account and the project has zero cost.
 *
 * How it works:
 *  1. On opening the screen, the server is asked which providers it has active (those with keys set).
 *  2. Pressing an active button requests the provider's address from the server (`POST /auth/social/start`) and the
 *     browser is taken there. The provider returns the person to the server, which decides and redirects back
 *     (`?social=<code>`, which the screens read with `useRetornoSocial`).
 *  3. A provider not activated stays visible, but warns that it is not yet available.
 * Sign-up remains by invitation ONLY: with `intencion="register"` the provider only confirms the email.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { useAviso } from "@/componentes/ui/Avisos";
import { useDatos } from "@/datos/fuente";
import type { ProveedorSocial } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";

/** Available providers and the text of their button (the order is the screen's). */
const PROVEEDORES: readonly { id: ProveedorSocial; texto: ClaveTexto }[] = [
  { id: "google", texto: "socialGoogle" },
  { id: "microsoft", texto: "socialMicrosoft" },
  { id: "github", texto: "socialGithub" },
];

/** Takes the browser to another address (separate so it can be replaced in tests). */
export const irA = {
  ir: (url: string) => window.location.assign(url),
};

interface Props {
  /** `login` (default) signs in with an already linked account; `register` only confirms the email for sign-up. */
  intencion?: "login" | "register";
  /** Called right before leaving for the provider (sign-up stores here what cannot be lost on return). */
  alSalir?: () => void;
}

export function AccesoSocial({ intencion = "login", alSalir }: Props) {
  const t = useTexto();
  const avisar = useAviso();
  const datos = useDatos();
  // Providers active on the server (`null` = not known yet: the buttons wait).
  const [activos, setActivos] = useState<ProveedorSocial[] | null>(null);
  const [saliendo, setSaliendo] = useState<ProveedorSocial | null>(null);
  useEffect(() => {
    let vivo = true;
    datos.acceso
      .proveedoresSociales()
      // If it cannot be known, they are treated as not active: the button warns instead of failing halfway.
      .then((lista) => vivo && setActivos(lista))
      .catch(() => vivo && setActivos([]));
    return () => {
      vivo = false;
    };
  }, [datos]);

  async function pulsar(id: ProveedorSocial) {
    if (!activos?.includes(id)) return avisar(t("socialSoon"));
    setSaliendo(id);
    try {
      const url = await datos.acceso.iniciarSocial(id, intencion);
      alSalir?.();
      irA.ir(url);
    } catch (err) {
      setSaliendo(null);
      avisar(t(claveDeError(err)));
    }
  }
  return (
    <section className="acceso-social" aria-labelledby="acceso-social-titulo">
      {/* Visual separator with the text "or continue with". */}
      <p id="acceso-social-titulo" className="acceso-social-o muted small">
        <span>{t("socialOr")}</span>
      </p>
      <div className="acceso-social-botones">
        {PROVEEDORES.map((p) => (
          <Boton
            key={p.id}
            data-proveedor={p.id}
            disabled={activos === null || saliendo !== null}
            onClick={() => void pulsar(p.id)}
          >
            {t(p.texto)}
          </Boton>
        ))}
      </div>
      {intencion === "register" && <p className="muted small">{t("socialRegHint")}</p>}
      {/* What is accepted and the data received: it must be seen BEFORE pressing. */}
      <p className="muted small acceso-social-legal">
        {t("socialLegalA")}
        <Link href="/legal/terminos" target="_blank">
          {t("footTerms")}
        </Link>
        {t("socialLegalB")}
        <Link href="/legal/privacidad" target="_blank">
          {t("footPriv")}
        </Link>
        {t("socialLegalC")}
      </p>
    </section>
  );
}
