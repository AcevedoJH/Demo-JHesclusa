"use client";

/**
 * A section's server selector. It sits at the very top of the section's screens
 * ("Social networks", "Email"…) and decides which server the data seen below belongs to.
 *
 * Three cases, so as not to show useless controls:
 *   - No connected server in the section → a notice with a link to "MCP servers".
 *   - A single server → just its name, as a fixed title (there is nothing to choose).
 *   - Two or more → a dropdown with all of them, with each one's pending count, and a star to mark the
 *     chosen server as favourite (the section opens with it on each visit).
 *
 * It is a native `<select>` (not an invented one): it already works with keyboard, screen reader and mobile with no effort.
 */
import Link from "next/link";
import { useSeccionesOpcional } from "@/componentes/panel/ProveedorSecciones";
import type { ServidorDeSeccion } from "@/datos/tipos";
import { AlertaServidorCaido } from "@/componentes/servidores/AlertaServidorCaido";
import { Boton } from "@/componentes/ui/Boton";
import { useAviso } from "@/componentes/ui/Avisos";
import { claveDeError } from "@/i18n/errores";
import { usePreferencias } from "@/i18n/proveedor";
import type { CategoriaServidor } from "@/lib/categoriasServidor";

export function SelectorServidor({ categoria }: { categoria: CategoriaServidor }) {
  const { t } = usePreferencias();
  const secciones = useSeccionesOpcional();
  const avisar = useAviso();
  // Without a provider (tests or standalone screens) or still loading: nothing is shown.
  if (!secciones || secciones.cargando) return null;

  const seccion = secciones.secciones.find((s) => s.categoria === categoria);
  const elegido = secciones.elegido(categoria);
  if (!seccion || !elegido) {
    return (
      <p className="selector-servidor" data-testid="selector-vacio">
        {t("selSinServidores")} <Link href="/servers">{t("selVerServidores")}</Link>
      </p>
    );
  }

  if (seccion.servidores.length === 1) {
    return (
      <>
        <p className="selector-servidor" data-testid="servidor-unico">
          <strong>{elegido.nombre}</strong>
        </p>
        <AvisoCaidaDeSeccion servidor={elegido} />
      </>
    );
  }

  /** "Name (3 pending)" or "Name · offline": what helps decide without opening them all. */
  const texto = (s: (typeof seccion.servidores)[number]) =>
    s.estado === "offline"
      ? `${s.nombre} · ${t("selSinConexion")}`
      : s.pendientes !== null
        ? `${s.nombre} (${t("selPendientes", { n: s.pendientes })})`
        : s.nombre;

  const id = `selector-servidor-${categoria}`;
  const esFavorito = secciones.favorito === elegido.id;
  async function alternarFavorito() {
    try {
      await secciones!.marcarFavorito(esFavorito ? null : elegido!.id);
      avisar(t(esFavorito ? "selFavQuitado" : "selFavMarcado"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }
  return (
    <>
      <div className="selector-servidor field">
        <label htmlFor={id}>{t("selServidor")}</label>
        <div className="selector-servidor-fila">
          <select
            id={id}
            value={elegido.id}
            onChange={(e) => secciones.elegir(categoria, e.target.value)}
          >
            {seccion.servidores.map((s) => (
              <option key={s.id} value={s.id}>
                {texto(s)}
              </option>
            ))}
          </select>
          <Boton
            pequeno
            aria-pressed={esFavorito}
            title={t(esFavorito ? "selFavQuitar" : "selFavMarcar")}
            onClick={() => void alternarFavorito()}
          >
            <span aria-hidden="true">{esFavorito ? "★" : "☆"}</span>{" "}
            {t(esFavorito ? "selFavorito" : "selFavMarcar")}
          </Boton>
        </div>
      </div>
      <AvisoCaidaDeSeccion servidor={elegido} />
    </>
  );
}

/** Yellow "What to do?" button under the selector if the chosen server does not respond. */
function AvisoCaidaDeSeccion({ servidor }: { servidor: ServidorDeSeccion }) {
  if (servidor.estado !== "offline") return null;
  return (
    <div style={{ marginBottom: 14 }}>
      <AlertaServidorCaido id={servidor.id} nombre={servidor.nombre} />
    </div>
  );
}
