"use client";

/**
 * "Administrator permissions" block. Three AREAS (users, moderation and invitations) and, within
 * each, two LEVELS chosen with indented, collapsible radio buttons:
 *   users         → view only · view and manage (suspend, reactivate, 2FA, log)
 *   moderation    → view only · view and manage (decide and reply)
 *   invitations   → invite only · invite and manage (regenerate code, revoke, delete)
 * Ticking the area outside ticks the highest level ("manage" includes the one below); it can be lowered to "only…".
 *
 * The expiry is an exact MOMENT. It is chosen in an "The permission expires in" dropdown: 1, 4, 8 or 12 hours, 1 day,
 * 1 week, 1 month, 3 months, "No expiry" or "Customise"; only with "Customise" do the date and time appear
 * (the person's time zone, Madrid by default). Outwards an ISO instant is always delivered (or empty = does not
 * expire). If only the day is given, it is valid until 23:59.
 * Each area's fold arrow sits next to its text and is ALWAYS visible: an area can be opened without ticking it
 * to see its levels (choosing one ticks it).
 *
 * It is shared by the invite window and the manage-user window. What is put inside (`children`) is shown at the
 * end of the block (notices).
 */
import { useId, useState, type ReactNode } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import type { PermisoAdmin } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { expandirPermisos } from "@/lib/permisos";
import { inputLocalAIso, isoAInputLocal } from "@/lib/zonaHoraria";

/** The areas, with the low and high level and the texts of each thing. */
const AREAS: {
  id: "users" | "moderation" | "invitations";
  bajo: PermisoAdmin;
  alto: PermisoAdmin;
  titulo: ClaveTexto;
  textoBajo: ClaveTexto;
  textoAlto: ClaveTexto;
}[] = [
  {
    id: "users",
    bajo: "users_view",
    alto: "users_manage",
    titulo: "permUsers",
    textoBajo: "permUsersView",
    textoAlto: "permUsersManage",
  },
  {
    id: "moderation",
    bajo: "moderation_view",
    alto: "moderation_manage",
    titulo: "permModeration",
    textoBajo: "permModView",
    textoAlto: "permModManage",
  },
  {
    id: "invitations",
    bajo: "invitations_send",
    alto: "invitations_manage",
    titulo: "permInvitations",
    textoBajo: "permInvSend",
    textoAlto: "permInvManage",
  },
];

/** The expiry dropdown's options: minutes from now (0 = no expiry; -1 = customise). */
const PLAZOS: { valor: string; minutos: number; texto: ClaveTexto }[] = [
  { valor: "60", minutos: 60, texto: "permQ1h" },
  { valor: "240", minutos: 240, texto: "permQ4h" },
  { valor: "480", minutos: 480, texto: "permQ8h" },
  { valor: "720", minutos: 720, texto: "permQ12h" },
  { valor: "1440", minutos: 1440, texto: "permQ1d" },
  { valor: "10080", minutos: 7 * 1440, texto: "permQ1w" },
  { valor: "43200", minutos: 30 * 1440, texto: "permQ1m" },
  { valor: "129600", minutos: 90 * 1440, texto: "permQ3m" },
  { valor: "none", minutos: 0, texto: "permQNone" },
  { valor: "custom", minutos: -1, texto: "permQCustom" },
];

interface Props {
  permisos: PermisoAdmin[];
  onPermisos: (permisos: PermisoAdmin[]) => void;
  /** Expiry moment as an ISO instant, or empty if it does not expire. */
  caduca: string;
  onCaduca: (iso: string) => void;
  children?: ReactNode;
}

export function CamposPermisos({ permisos, onPermisos, caduca, onCaduca, children }: Props) {
  const { t } = usePreferencias();
  // Which areas are folded (it only affects what is seen, not what is granted).
  // Without its own choice, an area is open if ticked and closed if not.
  const [abiertasA, setAbiertasA] = useState<Record<string, boolean | undefined>>({});
  // Which period is chosen; if a date already comes (editing), it is "Customise".
  const [plazo, setPlazo] = useState(caduca ? "custom" : "none");
  const idPlazo = useId();
  // Date and time as the person types them; the time may be empty while they type.
  const inicial = caduca ? isoAInputLocal(caduca) : "";
  const [fecha, setFecha] = useState(inicial.slice(0, 10));
  const [hora, setHora] = useState(inicial.slice(11, 16));
  // "Today" is fixed when the block opens: a past day cannot be chosen.
  const [hoy] = useState(() => isoAInputLocal(new Date().toISOString()).slice(0, 10));

  const efectivos = expandirPermisos(permisos);
  const nivelDe = (a: (typeof AREAS)[number]): "none" | "bajo" | "alto" =>
    efectivos.includes(a.alto) ? "alto" : efectivos.includes(a.bajo) ? "bajo" : "none";

  /** Changes the level of ONE area and leaves the others as they were. */
  function ponerNivel(a: (typeof AREAS)[number], nivel: "none" | "bajo" | "alto") {
    const resto = permisos.filter((p) => p !== a.bajo && p !== a.alto);
    onPermisos(
      expandirPermisos(nivel === "none" ? resto : [...resto, nivel === "alto" ? a.alto : a.bajo]),
    );
  }

  /** Recomputes the instant from what was typed (no time = 23:59) and hands it to whoever uses it. */
  function actualizarCaducidad(nuevaFecha: string, nuevaHora: string) {
    setFecha(nuevaFecha);
    setHora(nuevaHora);
    if (nuevaFecha === "") return onCaduca("");
    onCaduca(inputLocalAIso(`${nuevaFecha}T${nuevaHora === "" ? "23:59" : nuevaHora}`) ?? "");
  }

  /** Chooses a period from the dropdown: computes the moment (or empties it, or lets one be typed by hand). */
  function elegirPlazo(valor: string) {
    setPlazo(valor);
    const minutos = PLAZOS.find((p) => p.valor === valor)?.minutos ?? 0;
    if (minutos < 0) return; // Customise: what was already there stays and is edited by hand.
    if (minutos === 0) return actualizarCaducidad("", "");
    const cuando = new Date();
    cuando.setMinutes(cuando.getMinutes() + minutos);
    const local = isoAInputLocal(cuando.toISOString());
    actualizarCaducidad(local.slice(0, 10), local.slice(11, 16));
  }

  return (
    <div className="card card-pad" style={{ margin: 0 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{t("permTitle")}</div>

      {AREAS.map((a) => {
        const nivel = nivelDe(a);
        const abierta = abiertasA[a.id] ?? nivel !== "none";
        const nombre = t(a.titulo);
        return (
          <div key={a.id} data-area={a.id}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Casilla
                checked={nivel !== "none"}
                // Ticking outside = the highest level; unticking = nothing of that area.
                onChange={(e) => {
                  ponerNivel(a, e.target.checked ? "alto" : "none");
                  setAbiertasA((p) => ({ ...p, [a.id]: undefined }));
                }}
              >
                {nombre}
              </Casilla>
              {/* Always visible and stuck to the text: it serves to see the levels without ticking anything. */}
              <Boton
                pequeno
                type="button"
                aria-expanded={abierta}
                aria-label={t("permFold", { a: nombre })}
                onClick={() => setAbiertasA((p) => ({ ...p, [a.id]: !abierta }))}
              >
                {abierta ? "▾" : "▸"}
              </Boton>
            </div>
            {abierta && (
              <div
                role="radiogroup"
                aria-label={nombre}
                style={{ margin: "0 0 6px 26px", display: "grid", gap: 2 }}
              >
                {[
                  { valor: "bajo" as const, texto: a.textoBajo },
                  { valor: "alto" as const, texto: a.textoAlto },
                ].map((o) => (
                  <div className="check" key={o.valor}>
                    <input
                      id={`perm-${a.id}-${o.valor}`}
                      type="radio"
                      name={`perm-${a.id}`}
                      checked={nivel === o.valor}
                      onChange={() => ponerNivel(a, o.valor)}
                    />
                    <label htmlFor={`perm-${a.id}-${o.valor}`} className="small">
                      {t(o.texto)}
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      <p className="hint small" style={{ margin: "6px 0 0" }}>
        {t("permLimits")}
      </p>

      <div style={{ marginTop: 10 }}>
        <div style={{ fontWeight: 600, marginBottom: 4 }}>{t("permExpires")}</div>
        <div className="field" style={{ margin: 0 }}>
          <select
            id={idPlazo}
            aria-label={t("permExpires")}
            value={plazo}
            onChange={(e) => elegirPlazo(e.target.value)}
          >
            {PLAZOS.map((p) => (
              <option key={p.valor} value={p.valor}>
                {t(p.texto)}
              </option>
            ))}
          </select>
        </div>
        {plazo === "custom" && (
          <>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              <div style={{ width: 170 }}>
                <Campo
                  etiqueta={t("permExpiresDate")}
                  type="date"
                  min={hoy}
                  value={fecha}
                  onChange={(e) => actualizarCaducidad(e.target.value, hora)}
                />
              </div>
              <div style={{ width: 130 }}>
                <Campo
                  etiqueta={t("permExpiresTime")}
                  type="time"
                  value={hora}
                  disabled={fecha === ""}
                  onChange={(e) => actualizarCaducidad(fecha, e.target.value)}
                />
              </div>
            </div>
            <p className="hint small" style={{ margin: "4px 0 0" }}>
              {t("permExpiresHint")}
            </p>
          </>
        )}
      </div>
      {children}
    </div>
  );
}
