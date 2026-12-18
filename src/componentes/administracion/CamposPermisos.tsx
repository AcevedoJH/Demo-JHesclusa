"use client";

/**
 * Bloque de «Permisos de administrador» (doc 20 §3.10). Tres ÁREAS (usuarios, moderación e invitaciones) y, dentro
 * de cada una, dos NIVELES que se eligen con botones de opción sangrados y plegables:
 *   usuarios      → solo ver · ver y gestionar (suspender, reactivar, 2FA, registro)
 *   moderación    → solo ver · ver y gestionar (decidir y responder)
 *   invitaciones  → solo invitar · invitar y gestionar (regenerar código, revocar, borrar)
 * Marcar el área por fuera marca el nivel más alto («gestionar» incluye el de abajo); se puede bajar al de «solo…».
 *
 * La caducidad es un MOMENTO exacto. Se elige en un desplegable «El permiso caduca en»: 1, 4, 8 o 12 horas, 1 día,
 * 1 semana, 1 mes, 3 meses, «Sin caducidad» o «Personalizar»; solo con «Personalizar» aparecen la fecha y la hora
 * (zona horaria de la persona, Madrid por defecto). Hacia fuera se entrega siempre un instante ISO (o vacío = no
 * caduca). Si se pone solo el día, vale hasta las 23:59.
 * La flecha de plegar de cada área sale pegada a su texto y está SIEMPRE visible: se puede abrir un área sin marcarla
 * para ver sus niveles (elegir uno la marca).
 *
 * Lo comparten la ventana de invitar y la de gestionar un usuario. Lo que se pone dentro (`children`) se muestra al
 * final del bloque (avisos).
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

/** Las áreas, con el nivel bajo y el alto y los textos de cada cosa. */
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

/** Las opciones del desplegable de caducidad: minutos desde ahora (0 = sin caducidad; -1 = personalizar). */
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
  /** Momento de caducidad como instante ISO, o vacío si no caduca. */
  caduca: string;
  onCaduca: (iso: string) => void;
  children?: ReactNode;
}

export function CamposPermisos({ permisos, onPermisos, caduca, onCaduca, children }: Props) {
  const { t } = usePreferencias();
  // Qué áreas están plegadas (solo afecta a lo que se ve, no a lo que se concede).
  // Sin elección propia, un área está abierta si está marcada y cerrada si no.
  const [abiertasA, setAbiertasA] = useState<Record<string, boolean | undefined>>({});
  // Qué plazo hay elegido; si ya viene una fecha (editar), es «Personalizar».
  const [plazo, setPlazo] = useState(caduca ? "custom" : "none");
  const idPlazo = useId();
  // Fecha y hora tal como las escribe la persona; la hora puede estar vacía mientras escribe.
  const inicial = caduca ? isoAInputLocal(caduca) : "";
  const [fecha, setFecha] = useState(inicial.slice(0, 10));
  const [hora, setHora] = useState(inicial.slice(11, 16));
  // «Hoy» se fija al abrir el bloque: no se puede elegir un día pasado.
  const [hoy] = useState(() => isoAInputLocal(new Date().toISOString()).slice(0, 10));

  const efectivos = expandirPermisos(permisos);
  const nivelDe = (a: (typeof AREAS)[number]): "none" | "bajo" | "alto" =>
    efectivos.includes(a.alto) ? "alto" : efectivos.includes(a.bajo) ? "bajo" : "none";

  /** Cambia el nivel de UN área y deja las demás como estaban. */
  function ponerNivel(a: (typeof AREAS)[number], nivel: "none" | "bajo" | "alto") {
    const resto = permisos.filter((p) => p !== a.bajo && p !== a.alto);
    onPermisos(
      expandirPermisos(nivel === "none" ? resto : [...resto, nivel === "alto" ? a.alto : a.bajo]),
    );
  }

  /** Recalcula el instante a partir de lo escrito (sin hora = 23:59) y se lo pasa a quien lo usa. */
  function actualizarCaducidad(nuevaFecha: string, nuevaHora: string) {
    setFecha(nuevaFecha);
    setHora(nuevaHora);
    if (nuevaFecha === "") return onCaduca("");
    onCaduca(inputLocalAIso(`${nuevaFecha}T${nuevaHora === "" ? "23:59" : nuevaHora}`) ?? "");
  }

  /** Elige un plazo del desplegable: calcula el momento (o lo vacía, o deja escribir uno a mano). */
  function elegirPlazo(valor: string) {
    setPlazo(valor);
    const minutos = PLAZOS.find((p) => p.valor === valor)?.minutos ?? 0;
    if (minutos < 0) return; // Personalizar: lo que ya hubiera se queda y se edita a mano.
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
                // Marcar por fuera = el nivel más alto; desmarcar = nada de esa área.
                onChange={(e) => {
                  ponerNivel(a, e.target.checked ? "alto" : "none");
                  setAbiertasA((p) => ({ ...p, [a.id]: undefined }));
                }}
              >
                {nombre}
              </Casilla>
              {/* Siempre visible y pegada al texto: sirve para ver los niveles sin marcar nada. */}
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
