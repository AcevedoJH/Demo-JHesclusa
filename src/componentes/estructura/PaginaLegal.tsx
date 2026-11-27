"use client";

/**
 * Página legal (aviso, privacidad, cookies o términos). Muestra el contenido de
 * contenido/legal.ts en el idioma elegido y convierte cada norma citada en un enlace
 * directo al texto oficial (regla del titular; doc 10 §15).
 */
import { useRouter } from "next/navigation";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { NORMAS } from "@/contenido/normas";
import { contenidoLegal, type ClaveLegal } from "@/contenido/legal";
import { usePreferencias } from "@/i18n/proveedor";

export function PaginaLegal({ clave }: { clave: ClaveLegal }) {
  const { idioma, t } = usePreferencias();
  const router = useRouter();
  const pagina = contenidoLegal(idioma)[clave];

  // «Volver»: atrás en el historial si lo hay; si se abrió la página directamente, al acceso.
  function volver() {
    if (window.history.length > 1) router.back();
    else router.push("/login");
  }

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login legal">
        <Marca />
        <Alerta tipo="warn">{t("lgDraft")}</Alerta>
        <h1>{pagina.titulo}</h1>
        <p className="muted small">{t("lgUpdated")}</p>
        {pagina.secciones.map((seccion) => (
          <section key={seccion.titulo}>
            <h2>{seccion.titulo}</h2>
            <p>{seccion.texto}</p>
            {seccion.normas.length > 0 && (
              <p className="small muted normas">
                {t("lgLaws")}{" "}
                {seccion.normas.map((n, i) => (
                  <span key={n}>
                    {i > 0 && " · "}
                    <a href={NORMAS[n].url} target="_blank" rel="noopener noreferrer">
                      {NORMAS[n].nombre}
                    </a>
                  </span>
                ))}
              </p>
            )}
          </section>
        ))}
        <p style={{ marginTop: 18 }}>
          <Boton pequeno onClick={volver}>
            {t("lgBack")}
          </Boton>
        </p>
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
