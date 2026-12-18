"use client";

/**
 * Application logo: the symbol (file in /public) and the name.
 *
 * With `enlace`, the brand is a link to the home page (`/`): on a website, pressing the logo always takes "home".
 * It is used in the panel, on the sign-in screens and in messages. The public site's header
 * already wraps the brand in its own link, so there it is used without `enlace` (links are not nested).
 */
import Image from "next/image";
import Link from "next/link";
import { useTexto } from "@/i18n/proveedor";

export function Marca({ enlace = false }: { enlace?: boolean }) {
  const t = useTexto();
  const marca = (
    <div className="brand">
      {/* empty alt: it is decorative, the name is already written beside it */}
      <Image className="brand-mark" src="/favicon.svg" alt="" width={30} height={30} unoptimized />
      {/* The symbol is already the "J": next to the text it reads "JHesclusa". In any other text it is written "JHesclusa". The "H" is bold and the rest in normal weight */}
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
