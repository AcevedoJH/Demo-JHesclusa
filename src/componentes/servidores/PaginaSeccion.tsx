"use client";

/**
 * Pantalla de una sección de categoría que NO tiene pantalla propia (correo, calendario, notas, mensajería,
 * otros). Según el ADR-029 solo se construye una pantalla especializada cuando existe un contrato que el panel
 * entiende (hoy, la cola de aprobación de publicaciones); para el resto vale lo común: la página del servidor
 * con su Resumen, Herramientas, Ajustes y Actividad. Por eso esta pantalla es solo dos piezas ya hechas:
 *   - el selector de servidor de arriba (ADR-030), y
 *   - la página del servidor elegido.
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

  // «Redes sociales» es la bandeja: esa ruta tiene su propia pantalla.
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
      {/* `key`: al elegir otro servidor la página se monta de nuevo y no arrastra datos del anterior. */}
      {elegido && <PaginaServidor key={elegido.id} id={elegido.id} />}
    </>
  );
}
