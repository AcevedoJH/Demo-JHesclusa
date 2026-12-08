"use client";

/**
 * Ventana para CONFIGURAR el servidor multiuso de la plataforma (idea futura, doc 28).
 *
 * La persona activa los módulos que necesita y rellena sus datos; abajo se resumen las herramientas
 * que verá su agente. Hoy es solo la EXPERIENCIA (datos de ejemplo): el servidor real se construirá
 * como proyecto aparte, después de la beta. Los módulos son piezas predefinidas, nunca código del usuario.
 */
import { useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { CampoSecreto } from "@/componentes/ui/CampoSecreto";
import { Casilla } from "@/componentes/ui/Casilla";
import { Modal } from "@/componentes/ui/Modal";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useTexto } from "@/i18n/proveedor";
import type { ClaveTexto } from "@/i18n/es";

/** Campo de un módulo: clave de texto de su etiqueta y tipo de entrada. */
interface CampoModulo {
  etiqueta: ClaveTexto;
  tipo: "text" | "url" | "password";
}

/** Descripción de cada módulo: sus textos, sus campos y las herramientas que añade al activarlo. */
const MODULOS: {
  id: string;
  nombre: ClaveTexto;
  descripcion: ClaveTexto;
  herramientas: string[];
  campos: CampoModulo[];
  /** Muestra la casilla «Requerir mi aprobación» (acciones hacia fuera, marcada por defecto). */
  aprobacion?: boolean;
  /** Muestra la nota de protección SSRF (módulos que llaman a una dirección externa). */
  ssrf?: boolean;
}[] = [
  {
    id: "instagram",
    nombre: "multiModIg",
    descripcion: "multiModIgD",
    herramientas: ["schedule_instagram_post", "get_scheduled_post_status"],
    campos: [
      { etiqueta: "multiIgToken", tipo: "password" },
      { etiqueta: "multiIgId", tipo: "text" },
    ],
    aprobacion: true,
  },
  {
    id: "webhook",
    nombre: "multiModWh",
    descripcion: "multiModWhD",
    herramientas: ["send_webhook"],
    campos: [
      { etiqueta: "multiWhUrl", tipo: "url" },
      { etiqueta: "multiWhSecret", tipo: "password" },
    ],
    ssrf: true,
  },
  {
    id: "api",
    nombre: "multiModApi",
    descripcion: "multiModApiD",
    herramientas: ["call_api"],
    campos: [
      { etiqueta: "multiApiUrl", tipo: "url" },
      { etiqueta: "multiApiHeader", tipo: "text" },
      { etiqueta: "multiApiHeaderVal", tipo: "password" },
    ],
    ssrf: true,
  },
  {
    id: "notas",
    nombre: "multiModNt",
    descripcion: "multiModNtD",
    herramientas: ["save_note", "list_notes"],
    campos: [],
  },
];

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  /** Se llama al guardar, con los módulos activados. */
  onGuardar: (modulos: string[], nombre: string) => void;
  /** Error del servidor sobre el nombre (p. ej. repetido), para enseñarlo junto al campo. */
  errorNombre?: ClaveTexto | null;
}

/** Contenido: vive dentro del Modal, así que su estado se descarta al cerrarse. */
function Formulario({ onCerrar, onGuardar, errorNombre }: Omit<Props, "abierto">) {
  const t = useTexto();
  const [activos, setActivos] = useState<string[]>([]);
  const [aprobacion, setAprobacion] = useState(true);
  const [nombre, setNombre] = useState("");

  const herramientas = MODULOS.filter((m) => activos.includes(m.id)).flatMap((m) => m.herramientas);

  function alternar(id: string, marcado: boolean) {
    setActivos((previos) => (marcado ? [...previos, id] : previos.filter((x) => x !== id)));
  }

  return (
    <>
      <Alerta tipo="info" style={{ margin: "0 0 12px" }}>
        {t("multiMockNote")}
      </Alerta>
      <Campo
        etiqueta={t("multiName")}
        ayuda={t("multiNameHint")}
        value={nombre}
        maxLength={40}
        autoComplete="off"
        onChange={(e) => setNombre(e.target.value)}
        error={errorNombre ? t(errorNombre) : undefined}
      />
      <p className="muted small" style={{ margin: "0 0 10px" }}>
        {t("multiIntro")}
      </p>
      <div className="form">
        {MODULOS.map((m) => {
          const activo = activos.includes(m.id);
          return (
            <Tarjeta key={m.id} relleno role="group" aria-label={t(m.nombre)} style={{ margin: 0 }}>
              <Casilla checked={activo} onChange={(e) => alternar(m.id, e.target.checked)}>
                <b>{t(m.nombre)}</b>
                <br />
                <span className="muted small">{t(m.descripcion)}</span>
              </Casilla>
              {/* Los campos del módulo solo aparecen al activarlo. */}
              {activo && m.campos.length > 0 && (
                <div className="form" style={{ marginTop: 10 }}>
                  {m.campos.map((c) =>
                    // Los secretos (token, clave de firma...) se ven solo unos segundos.
                    c.tipo === "password" ? (
                      <CampoSecreto key={c.etiqueta} etiqueta={t(c.etiqueta)} />
                    ) : (
                      <Campo
                        key={c.etiqueta}
                        etiqueta={t(c.etiqueta)}
                        type={c.tipo}
                        autoComplete="off"
                      />
                    ),
                  )}
                  {m.aprobacion && (
                    <Casilla checked={aprobacion} onChange={(e) => setAprobacion(e.target.checked)}>
                      {t("multiNeedApproval")}
                    </Casilla>
                  )}
                  {m.ssrf && (
                    <p className="hint small" style={{ margin: 0 }}>
                      {t("multiSsrf")}
                    </p>
                  )}
                </div>
              )}
            </Tarjeta>
          );
        })}
      </div>
      {/* Resumen en vivo (se anuncia a lectores de pantalla). */}
      <p className="small" style={{ margin: "12px 0 0" }} role="status" aria-live="polite">
        <b>{t("multiYourTools")}</b> {herramientas.length}
        <br />
        <span className="mono small">
          {herramientas.length > 0 ? herramientas.join(", ") : "—"}
        </span>
      </p>
      <p className="muted small" style={{ margin: "6px 0 0" }}>
        {t("multiSecretsNote")}
      </p>
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton onClick={onCerrar}>{t("cancel")}</Boton>
        <Boton
          variante="primary"
          alFinal
          disabled={activos.length === 0 || nombre.trim() === ""}
          onClick={() => onGuardar(activos, nombre.trim())}
        >
          {t("multiSave")}
        </Boton>
      </div>
    </>
  );
}

export function ModalMultiuso({ abierto, onCerrar, onGuardar, errorNombre }: Props) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("multiTitle")} onCerrar={onCerrar}>
      <Formulario onCerrar={onCerrar} onGuardar={onGuardar} errorNombre={errorNombre} />
    </Modal>
  );
}
