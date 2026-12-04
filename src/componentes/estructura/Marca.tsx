"use client";

/**
 * Logotipo de la aplicación: el símbolo (archivo en /public) y el nombre.
 *
 * Con `enlace`, la marca es un enlace a la portada (`/`): en una web, pulsar el logo siempre lleva «a casa»
 * (pedido del titular, 2026-12-04). Se usa en el panel, en las pantallas de acceso y en los mensajes. La cabecera
 * del sitio público ya envuelve la marca en su propio enlace, así que ahí se usa sin `enlace` (no se anidan enlaces).
 */
import Image from "next/image";
import Link from "next/link";
import { useTexto } from "@/i18n/proveedor";

export function Marca({ enlace = false }: { enlace?: boolean }) {
  const t = useTexto();
  const marca = (
    <div className="brand">
      {/* alt vacío: es decorativo, el nombre ya está escrito al lado */}
      <Image className="brand-mark" src="/favicon.svg" alt="" width={30} height={30} unoptimized />
      {/* El símbolo ya es la «J»: junto al texto lee «JHesclusa» (ADR-043). En cualquier otro texto se escribe «JHesclusa». La «H» va en negrita y el resto en peso normal */}
      <span>
        <strong>H</strong>esclusa
      </span>
    </div>
  );
  if (!enlace) return marca;
  return (
    <Link href="/" className="marca-enlace" aria-label={t("goHome")}>
      {marca}
    </Link>
  );
}
