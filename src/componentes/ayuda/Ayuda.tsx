"use client";

/**
 * Pantalla «Ayuda»: buscador y lista de temas. Cada tema se abre y se cierra con su botón
 * (aria-expanded); si la búsqueda deja un solo tema, se muestra abierto. Los temas de
 * administración solo aparecen a quien tiene el permiso (doc 20 §3.10).
 */
import Link from "next/link";
import { useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Campo } from "@/componentes/ui/Campo";
import { CuerpoGuia } from "@/componentes/ui/CuerpoGuia";
import { IconoDesplegar } from "@/componentes/ui/Iconos";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { ARTICULOS_AYUDA } from "@/contenido/ayuda";
import { useSesion } from "@/datos/sesion";
import { usePreferencias } from "@/i18n/proveedor";
import { articulosVisibles, buscarAyuda } from "@/lib/ayuda";

export function Ayuda() {
  const { idioma, t } = usePreferencias();
  const { sesion } = useSesion();
  const [consulta, setConsulta] = useState("");
  // Temas abiertos a mano (por su id).
  const [abiertos, setAbiertos] = useState<string[]>([]);

  if (sesion.estado !== "autenticado") return null;
  const disponibles = articulosVisibles(ARTICULOS_AYUDA, sesion.usuario);
  const resultados = buscarAyuda(disponibles, consulta, idioma);
  const hayBusqueda = consulta.trim() !== "";

  function alternar(id: string) {
    setAbiertos((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  return (
    <section>
      <p className="muted">{t("helpIntro")}</p>
      <Tarjeta relleno style={{ marginBottom: 12 }}>
        <Campo
          etiqueta={t("helpSearch")}
          type="search"
          autoComplete="off"
          placeholder={t("helpSearchPh")}
          value={consulta}
          onChange={(e) => setConsulta(e.target.value)}
        />
      </Tarjeta>

      <p className="muted small" role="status" aria-live="polite" style={{ margin: "0 0 8px" }}>
        {t("helpCount", { n: resultados.length, total: disponibles.length })}
      </p>

      {resultados.length === 0 && (
        <Alerta tipo="info">
          <b>{t("helpNone", { q: consulta.trim() })}</b> {t("helpNoneHint")}
        </Alerta>
      )}

      <div style={{ display: "grid", gap: 8 }}>
        {resultados.map((a) => {
          // Con un único resultado de búsqueda se muestra abierto.
          const abierto = abiertos.includes(a.id) || (hayBusqueda && resultados.length === 1);
          const idCuerpo = `ayuda-${a.id}`;
          return (
            <Tarjeta key={a.id} relleno className="help-card">
              <h2 style={{ margin: 0 }}>
                <button
                  type="button"
                  className="help-toggle"
                  aria-expanded={abierto}
                  aria-controls={idCuerpo}
                  onClick={() => alternar(a.id)}
                >
                  <span>{a.titulo[idioma]}</span>
                  <span className="muted small" style={{ fontWeight: 400 }}>
                    {a.resumen[idioma]}
                  </span>
                  {/* Punta de flecha: avisa de que el tema se despliega y gira al abrirse. */}
                  <IconoDesplegar />
                </button>
              </h2>
              <div id={idCuerpo} hidden={!abierto} style={{ marginTop: 8 }}>
                <div className="small">
                  <CuerpoGuia
                    parrafos={a.cuerpo[idioma]}
                    etiquetaPasos={t("guidePasos")}
                    etiquetaAbrir={t("guideOpenAll")}
                    etiquetaCerrar={t("guideCloseAll")}
                    nivel={3}
                  />
                </div>
                {a.enlace && <Link href={a.enlace.ruta}>{a.enlace.texto[idioma]}</Link>}
              </div>
            </Tarjeta>
          );
        })}
      </div>

      {/* Sobre una tarjeta blanca para que el enlace tenga contraste suficiente (WCAG AA). */}
      <Tarjeta relleno style={{ marginTop: 16 }}>
        <p className="small" style={{ margin: 0 }}>
          {t("helpContactCta")} <Link href="/contact">{t("helpContactLink")}</Link>
        </p>
      </Tarjeta>
    </section>
  );
}
