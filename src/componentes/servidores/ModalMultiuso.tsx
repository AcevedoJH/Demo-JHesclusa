"use client";

/**
 * Ventana para CREAR un servidor multiuso desde el catálogo (decisión del titular, 2026-12-08):
 * UN servidor multiuso = UNA función. La persona le pone un NOMBRE y elige en un desplegable «Qué hará
 * este servidor» (Instagram, webhook, avisos al móvil, API, correo, notas). Para otra función se crea
 * OTRO servidor. Al crearlo, el panel abre su pestaña «Módulos» con los campos de esa función (los genera
 * el servidor MCP: así nunca se desincronizan) y allí se rellenan y se guardan; los secretos se cifran.
 */
import { useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Modal } from "@/componentes/ui/Modal";
import { useTexto } from "@/i18n/proveedor";
import type { ClaveTexto } from "@/i18n/es";

/** Las funciones que ofrece el MCP (los `id` son los del catálogo de módulos del MCP). */
export const FUNCIONES_MULTIUSO: {
  id: string;
  nombre: ClaveTexto;
  descripcion: ClaveTexto;
  herramientas: string[];
}[] = [
  {
    id: "instagram",
    nombre: "multiModIg",
    descripcion: "multiModIgD",
    herramientas: ["schedule_instagram_post", "get_scheduled_post_status"],
  },
  {
    id: "webhook",
    nombre: "multiModWh",
    descripcion: "multiModWhD",
    herramientas: ["send_webhook", "get_webhook_status"],
  },
  { id: "notify", nombre: "multiModAv", descripcion: "multiModAvD", herramientas: ["notify_me"] },
  { id: "api", nombre: "multiModApi", descripcion: "multiModApiD", herramientas: ["api_get"] },
  {
    id: "email",
    nombre: "multiModEm",
    descripcion: "multiModEmD",
    herramientas: ["send_email", "get_email_status"],
  },
  {
    id: "notes",
    nombre: "multiModNt",
    descripcion: "multiModNtD",
    herramientas: ["save_note", "list_notes"],
  },
];

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  /** Se llama al crear, con la función elegida (id del módulo) y el nombre. */
  onGuardar: (modulo: string, nombre: string) => void;
  /** Error del servidor sobre el nombre (p. ej. repetido), para enseñarlo junto al campo. */
  errorNombre?: ClaveTexto | null;
  /** Mientras se crea (evita pulsar dos veces). */
  ocupado?: boolean;
}

/** Contenido: vive dentro del Modal, así que su estado se descarta al cerrarse. */
function Formulario({ onCerrar, onGuardar, errorNombre, ocupado }: Omit<Props, "abierto">) {
  const t = useTexto();
  const [modulo, setModulo] = useState("");
  const [nombre, setNombre] = useState("");
  const funcion = FUNCIONES_MULTIUSO.find((f) => f.id === modulo);

  return (
    <>
      <p className="muted small" style={{ margin: "0 0 10px" }}>
        {t("multiIntro")}
      </p>
      <div className="form">
        <Campo
          etiqueta={t("multiName")}
          ayuda={t("multiNameHint")}
          value={nombre}
          maxLength={40}
          autoComplete="off"
          onChange={(e) => setNombre(e.target.value)}
          error={errorNombre ? t(errorNombre) : undefined}
        />
        <div className="field">
          <label htmlFor="multi-tipo">{t("multiTipoLabel")}</label>
          <select id="multi-tipo" value={modulo} onChange={(e) => setModulo(e.target.value)}>
            <option value="">{t("multiTipoPh")}</option>
            {FUNCIONES_MULTIUSO.map((f) => (
              <option key={f.id} value={f.id}>
                {t(f.nombre)}
              </option>
            ))}
          </select>
        </div>
        {funcion && (
          <Alerta tipo="info" style={{ margin: 0 }}>
            <b>{t(funcion.nombre)}</b>: {t(funcion.descripcion)}
          </Alerta>
        )}
      </div>
      {/* Resumen en vivo (se anuncia a lectores de pantalla). */}
      <p className="small" style={{ margin: "12px 0 0" }} role="status" aria-live="polite">
        <b>{t("multiYourTools")}</b> {funcion?.herramientas.length ?? 0}
        <br />
        <span className="mono small">{funcion ? funcion.herramientas.join(", ") : "—"}</span>
      </p>
      <p className="muted small" style={{ margin: "6px 0 0" }}>
        {t("multiNextStep")}
      </p>
      <p className="muted small" style={{ margin: "6px 0 0" }}>
        {t("multiSecretsNote")}
      </p>
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton onClick={onCerrar}>{t("cancel")}</Boton>
        <Boton
          variante="primary"
          alFinal
          disabled={!funcion || nombre.trim() === "" || ocupado === true}
          onClick={() => onGuardar(modulo, nombre.trim())}
        >
          {t("multiCreate")}
        </Boton>
      </div>
    </>
  );
}

export function ModalMultiuso({ abierto, onCerrar, onGuardar, errorNombre, ocupado }: Props) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("multiTitle")} onCerrar={onCerrar}>
      <Formulario
        onCerrar={onCerrar}
        onGuardar={onGuardar}
        errorNombre={errorNombre}
        ocupado={ocupado}
      />
    </Modal>
  );
}
