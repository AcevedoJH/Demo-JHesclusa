"use client";

/**
 * Tool explorer (from the server list): one card per open server, with its title and its
 * close button. The list itself (and the per-tool permissions) is in `ListaHerramientas`, which the
 * page of each server also uses. There are no switches here: it is only for looking.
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
  /** Closes this list (each open server has its own, with its close button). */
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
