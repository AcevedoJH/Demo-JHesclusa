"use client";

/**
 * Botones para entrar con la cuenta de otro proveedor (Google, Microsoft o GitHub) y el aviso
 * legal que los acompaña (doc 20 §3.2 bis y doc 10). Apple queda fuera por ahora: exige una
 * cuenta de pago y el proyecto es de coste cero (ADR-026).
 *
 * Cómo funciona (BE-15):
 *  1. Al abrir la pantalla se pregunta al servidor qué proveedores tiene activos (los que tienen claves puestas).
 *  2. Al pulsar un botón activo se pide al servidor la dirección del proveedor (`POST /auth/social/start`) y se
 *     lleva allí al navegador. El proveedor devuelve a la persona al servidor, que decide y redirige de vuelta
 *     (`?social=<código>`, que leen las pantallas con `useRetornoSocial`).
 *  3. Un proveedor sin activar sigue visible, pero avisa de que todavía no está disponible.
 * El registro sigue siendo SOLO por invitación: con `intencion="register"` el proveedor solo confirma el correo.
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

/** Proveedores disponibles y el texto de su botón (el orden es el de la pantalla). */
const PROVEEDORES: readonly { id: ProveedorSocial; texto: ClaveTexto }[] = [
  { id: "google", texto: "socialGoogle" },
  { id: "microsoft", texto: "socialMicrosoft" },
  { id: "github", texto: "socialGithub" },
];

/** Lleva al navegador a otra dirección (aparte para poder sustituirlo en las pruebas). */
export const irA = {
  ir: (url: string) => window.location.assign(url),
};

interface Props {
  /** `login` (por defecto) entra con una cuenta ya vinculada; `register` solo confirma el correo para el registro. */
  intencion?: "login" | "register";
  /** Se llama justo antes de salir al proveedor (el registro guarda aquí lo que no puede perderse al volver). */
  alSalir?: () => void;
}

export function AccesoSocial({ intencion = "login", alSalir }: Props) {
  const t = useTexto();
  const avisar = useAviso();
  const datos = useDatos();
  // Proveedores activos en el servidor (`null` = todavía no se sabe: los botones esperan).
  const [activos, setActivos] = useState<ProveedorSocial[] | null>(null);
  const [saliendo, setSaliendo] = useState<ProveedorSocial | null>(null);
  useEffect(() => {
    let vivo = true;
    datos.acceso
      .proveedoresSociales()
      // Si no se puede saber, se tratan como no activos: el botón avisa en vez de fallar a medias.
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
      {/* Separador visual con el texto «o continúa con». */}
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
      {/* Lo que se acepta y los datos que se reciben: debe verse ANTES de pulsar. */}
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
