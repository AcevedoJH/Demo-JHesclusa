"use client";

/**
 * Bloque de «Permisos de administrador»: qué puede hacer (invitar, revisar la moderación) y, si se
 * quiere, la fecha en la que caduca el rol (con atajos: 1 semana, 1 mes, 3 meses, sin caducidad).
 * Lo comparten la ventana de invitar y la de gestionar un usuario (doc 20 §3.10).
 * Lo que se pone dentro (`children`) se muestra al final del bloque (avisos).
 */
import { useState, type ReactNode } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import type { PermisoAdmin } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { sumarDias } from "@/lib/fechas";

/** Los atajos de fecha: días hasta la caducidad (0 = sin caducidad). */
const ATAJOS: { dias: number; texto: ClaveTexto }[] = [
  { dias: 7, texto: "permQ1w" },
  { dias: 30, texto: "permQ1m" },
  { dias: 90, texto: "permQ3m" },
  { dias: 0, texto: "permQNone" },
];

interface Props {
  permisos: PermisoAdmin[];
  onPermisos: (permisos: PermisoAdmin[]) => void;
  /** Fecha de caducidad (AAAA-MM-DD) o vacío si no caduca. */
  caduca: string;
  onCaduca: (fecha: string) => void;
  children?: ReactNode;
}

export function CamposPermisos({ permisos, onPermisos, caduca, onCaduca, children }: Props) {
  const t = useTexto();
  // «Hoy» se fija al abrir el bloque; la fecha mínima de caducidad es mañana.
  const [manana] = useState(() => sumarDias(new Date(), 1));

  function alternar(permiso: PermisoAdmin, marcado: boolean) {
    onPermisos(marcado ? [...permisos, permiso] : permisos.filter((p) => p !== permiso));
  }

  return (
    <div className="card card-pad" style={{ margin: 0 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{t("permTitle")}</div>
      <Casilla
        checked={permisos.includes("invitations")}
        onChange={(e) => alternar("invitations", e.target.checked)}
      >
        {t("permInvitations")}
      </Casilla>
      <Casilla
        checked={permisos.includes("moderation")}
        onChange={(e) => alternar("moderation", e.target.checked)}
      >
        {t("permModeration")}
      </Casilla>
      <div style={{ marginTop: 8 }}>
        <Campo
          etiqueta={t("permExpires")}
          type="date"
          min={manana}
          value={caduca}
          onChange={(e) => onCaduca(e.target.value)}
          ayuda={t("permExpiresHint")}
        />
        <div
          style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}
          role="group"
          aria-label={t("permQuick")}
        >
          {ATAJOS.map((a) => (
            <Boton
              key={a.texto}
              pequeno
              type="button"
              onClick={() => onCaduca(a.dias > 0 ? sumarDias(new Date(), a.dias) : "")}
            >
              {t(a.texto)}
            </Boton>
          ))}
        </div>
      </div>
      {children}
    </div>
  );
}
