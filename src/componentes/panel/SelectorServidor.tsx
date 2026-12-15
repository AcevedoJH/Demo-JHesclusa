"use client";

/**
 * Selector de servidor de una sección (ADR-030). Va arriba del todo de las pantallas de la sección
 * («Redes sociales», «Correo»…) y decide de qué servidor son los datos que se ven debajo.
 *
 * Tres casos, para no mostrar controles que no sirven:
 *   - Ningún servidor conectado en la sección → un aviso con un enlace a «Servidores MCP».
 *   - Un solo servidor → solo su nombre, como título fijo (no hay nada que elegir).
 *   - Dos o más → un desplegable con todos, con el número de pendientes de cada uno.
 *
 * Es un `<select>` nativo (no uno inventado): ya funciona con teclado, lector de pantalla y móvil sin esfuerzo.
 */
import Link from "next/link";
import { useSeccionesOpcional } from "@/componentes/panel/ProveedorSecciones";
import type { ServidorDeSeccion } from "@/datos/tipos";
import { AlertaServidorCaido } from "@/componentes/servidores/AlertaServidorCaido";
import { usePreferencias } from "@/i18n/proveedor";
import type { CategoriaServidor } from "@/lib/categoriasServidor";

export function SelectorServidor({ categoria }: { categoria: CategoriaServidor }) {
  const { t } = usePreferencias();
  const secciones = useSeccionesOpcional();
  // Sin proveedor (pruebas o pantallas sueltas) o todavía cargando: no se enseña nada.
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

  /** «Nombre (3 pendientes)» o «Nombre · sin conexión»: lo que ayuda a decidir sin abrirlos todos. */
  const texto = (s: (typeof seccion.servidores)[number]) =>
    s.estado === "offline"
      ? `${s.nombre} · ${t("selSinConexion")}`
      : s.pendientes !== null
        ? `${s.nombre} (${t("selPendientes", { n: s.pendientes })})`
        : s.nombre;

  const id = `selector-servidor-${categoria}`;
  return (
    <>
      <div className="selector-servidor field">
        <label htmlFor={id}>{t("selServidor")}</label>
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
      </div>
      <AvisoCaidaDeSeccion servidor={elegido} />
    </>
  );
}

/** Botón amarillo «¿Qué hacer?» bajo el selector si el servidor elegido no responde. */
function AvisoCaidaDeSeccion({ servidor }: { servidor: ServidorDeSeccion }) {
  if (servidor.estado !== "offline") return null;
  return (
    <div style={{ marginBottom: 14 }}>
      <AlertaServidorCaido id={servidor.id} nombre={servidor.nombre} />
    </div>
  );
}
