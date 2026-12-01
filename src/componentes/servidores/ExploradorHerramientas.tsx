"use client";

/**
 * Explorador de herramientas (desde la lista de servidores): una tarjeta por servidor abierto, con su título y su
 * botón de cerrar. La lista en sí (y los permisos por herramienta) está en `ListaHerramientas`, que también usa la
 * página de cada servidor. Aquí no hay interruptores: solo se mira.
 */
import { Boton } from "@/componentes/ui/Boton";
import { IconoCerrar } from "@/componentes/ui/Iconos";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import type { ServidorMcp } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";
import { ListaHerramientas } from "./ListaHerramientas";

export function ExploradorHerramientas({
  servidor,
  onCerrar,
}: {
  servidor: ServidorMcp;
  /** Cierra esta lista (cada servidor abierto tiene la suya, con su botón de cerrar). */
  onCerrar: () => void;
}) {
  const t = useTexto();
  const titulo = t("toolsTitleN", { servidor: servidor.nombre });
  return (
    <Tarjeta relleno style={{ marginTop: 16 }} id={`herramientas-${servidor.id}`}>
      <div
        style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}
      >
        <h2 style={{ margin: 0 }}>{titulo}</h2>
        <Boton
          pequeno
          aria-label={t("toolsClose", { servidor: servidor.nombre })}
          onClick={onCerrar}
        >
          <span className="icono-inline">
            <IconoCerrar />
          </span>{" "}
          {t("close")}
        </Boton>
      </div>
      <ListaHerramientas servidor={servidor} etiquetaRegion={titulo} />
    </Tarjeta>
  );
}
