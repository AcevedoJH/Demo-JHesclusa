"use client";

/**
 * Screen of a category section that has NO screen of its own (email, calendar, notes, messaging,
 * other). A specialised screen is only built when there is a contract the panel
 * understands (today, the publication approval queue); for the rest the common one applies: the server page
 * with its Summary, Tools, Settings and Activity. That is why this screen is just two ready-made pieces:
 *   - the server selector at the top, and
 *   - the chosen server's page.
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SelectorServidor } from "@/componentes/panel/SelectorServidor";
import { useSeccionesOpcional } from "@/componentes/panel/ProveedorSecciones";
import { PaginaServidor } from "@/componentes/servidores/PaginaServidor";
import { usePreferencias } from "@/i18n/proveedor";
import { CATEGORIAS_SERVIDOR } from "@/lib/categoriasServidor";

export function PaginaSeccion({ categoria }: { categoria: string }) {
  const { t } = usePreferencias();
  const router = useRouter();
  const secciones = useSeccionesOpcional();
  const conocida = CATEGORIAS_SERVIDOR.find((c) => c === categoria);

  // "Social networks" is the inbox: that route has its own screen.
  useEffect(() => {
    if (categoria === "social") router.replace("/inbox");
  }, [categoria, router]);

  if (!conocida || conocida === "social") return null;
  if (!secciones || secciones.cargando) {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }
  const elegido = secciones.elegido(conocida);
  return (
    <>
      <SelectorServidor categoria={conocida} />
      {/* `key`: on choosing another server the page is mounted anew and drags no data from the previous one. */}
      {elegido && <PaginaServidor key={elegido.id} id={elegido.id} />}
    </>
  );
}
