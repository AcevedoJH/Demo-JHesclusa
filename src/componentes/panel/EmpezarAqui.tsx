"use client";

/**
 * Empty screen of History and Inbox when the person has no social media server yet: instead of an
 * "under construction" (which looked like a half-made site) it says clearly there is no data yet, gives a first-steps
 * guide with links and offers a guided tour (the person starts it; never on its own).
 */
import Link from "next/link";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useTexto } from "@/i18n/proveedor";
import type { ClaveTexto } from "@/i18n/es";
import { fijarPasoRecorrido } from "@/lib/recorrido";

const PASOS: readonly { ruta: string; titulo: ClaveTexto; texto: ClaveTexto }[] = [
  { ruta: "/catalog", titulo: "nav_catalog", texto: "emp1" },
  { ruta: "/servers", titulo: "nav_servers", texto: "emp2" },
  { ruta: "/settings/tokens", titulo: "nav_tokens", texto: "emp3" },
];

export function EmpezarAqui() {
  const t = useTexto();
  return (
    <Tarjeta data-testid="empezar-aqui">
      <h2 style={{ marginTop: 0 }}>{t("empTitulo")}</h2>
      <p className="muted">{t("empIntro")}</p>
      <h3>{t("empParaEmpezar")}</h3>
      <ol className="empezar-pasos">
        {PASOS.map((p) => (
          <li key={p.ruta}>
            <Link href={p.ruta}>{t(p.titulo)}</Link> — {t(p.texto)}
          </li>
        ))}
      </ol>
      <div className="actions" style={{ border: 0 }}>
        <Boton variante="primary" onClick={() => fijarPasoRecorrido(0)}>
          {t("tourStart")}
        </Boton>
      </div>
    </Tarjeta>
  );
}
