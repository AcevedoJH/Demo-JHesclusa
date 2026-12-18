"use client";

/**
 * Window to CREATE a multipurpose server from the catalogue:
 * ONE multipurpose server = ONE function. The person gives it a NAME and chooses in a "What will
 * this server do" dropdown (Instagram, webhook, phone notices, API, email, notes). For another function
 * ANOTHER server is created. On creating it, the panel opens its "Modules" tab with that function's fields (generated
 * by the MCP server: so they never get out of sync) and there they are filled in and saved; secrets are encrypted.
 */
import { useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Modal } from "@/componentes/ui/Modal";
import { useTexto } from "@/i18n/proveedor";
import type { ClaveTexto } from "@/i18n/es";

/** The functions the MCP offers (the `id`s are those of the MCP's module catalogue). */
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
  /** Called on creating, with the chosen function (module id) and the name. */
  onGuardar: (modulo: string, nombre: string) => void;
  /** Server error about the name (e.g. repeated), to show next to the field. */
  errorNombre?: ClaveTexto | null;
  /** While creating (avoids pressing twice). */
  ocupado?: boolean;
}

/** Content: it lives inside the Modal, so its state is discarded on closing. */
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
      {/* Live summary (announced to screen readers). */}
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
