"use client";

/**
 * Pantalla «Usuarios» (SOLO el titular; doc 20 §3.10). Lista todas las cuentas por orden
 * alfabético, con buscador por nombre o correo y selector «Mostrar 10 / 20 / 50 / 200 / Todos».
 * Al final de la lista se puede «Mostrar más» o «Mostrar todos». «Gestionar» abre la ventana para
 * dar, cambiar o quitar el rol de administrador y su caducidad.
 *
 * Privacidad: solo se ve quién es la persona, su rol y su última conexión; nunca lo que hace.
 */
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { useEffect, useId, useState } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useUsuarioActual } from "@/datos/sesion";
import { cumple } from "@/lib/permisos";
import { useDatos } from "@/datos/fuente";
import type { UsuarioListado } from "@/datos/tipos";
import { usePreferencias } from "@/i18n/proveedor";
import { fechaEnZona } from "@/lib/fechas";
import { ModalGestionarUsuario } from "./ModalGestionarUsuario";
import { useTextoRol } from "./useTextoRol";

/** Opciones del selector «Mostrar». */
const TAMANOS = ["10", "20", "50", "200", "all"] as const;
type Tamano = (typeof TAMANOS)[number];

const DIA_MS = 86_400_000;

/** Quita tildes y mayúsculas para que «alvaro» encuentre «Álvaro». */
const normalizar = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function Usuarios() {
  const { t } = usePreferencias();
  const datos = useDatos();
  const idTamano = useId();
  const [usuarios, setUsuarios] = useState<UsuarioListado[] | null>(null);
  const [error, setError] = useState<unknown>(false);
  const [intento, setIntento] = useState(0);
  const [consulta, setConsulta] = useState("");
  const [tamano, setTamano] = useState<Tamano>("10");
  // Cuántos se muestran; null = el tamaño elegido. «Mostrar más» lo aumenta; cambiar la búsqueda lo reinicia.
  const [mostrarN, setMostrarN] = useState<number | null>(null);
  const [gestionando, setGestionando] = useState<UsuarioListado | null>(null);
  // «Ahora» se fija al abrir la pantalla (los textos «hace…» no cambian solos).
  const [ahora] = useState(() => Date.now());

  useEffect(() => {
    let activo = true;
    datos.usuarios
      .listar()
      .then((lista) => {
        if (activo) setUsuarios(lista);
      })
      .catch((err) => {
        if (activo) setError(err);
      });
    return () => {
      activo = false;
    };
  }, [datos, intento]);

  /** «hoy», «hace 9 días», «hace 3 meses», «hace más de un año». */
  function ultimaConexion(iso: string | null): string {
    if (iso === null) return t("usrNever");
    const dias = Math.max(0, Math.floor((ahora - Date.parse(iso)) / DIA_MS));
    if (dias === 0) return t("usrToday");
    if (dias === 1) return t("usrYesterday");
    if (dias < 31) return t("usrDaysAgo", { n: dias });
    if (dias < 60) return t("usrMonthAgo");
    if (dias < 365) return t("usrMonthsAgo", { n: Math.floor(dias / 30) });
    return t("usrYearsAgo");
  }

  /** Baja automática por inactividad: 12 meses después de la última conexión. */
  function bajaPrevista(iso: string | null): string {
    if (iso === null) return "—";
    const fecha = new Date(Date.parse(iso));
    fecha.setFullYear(fecha.getFullYear() + 1);
    return fechaEnZona(fecha);
  }

  const textoRol = useTextoRol();
  // Quien solo puede VER ve «Ver» en lugar de «Gestionar» (la ventana es de consulta).
  const yo = useUsuarioActual();
  const puedeGestionar = !!yo && cumple(yo, "users_manage");

  if (error)
    return (
      <ErrorCarga
        mensaje="usrLoadErr"
        error={error}
        onReintentar={() => {
          setError(false);
          setIntento((n) => n + 1);
        }}
      />
    );
  if (usuarios === null) {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }

  // Filtro por nombre o correo (la lista ya viene en orden alfabético).
  const q = normalizar(consulta.trim());
  const coinciden = usuarios.filter(
    (u) => q === "" || normalizar(u.nombre).includes(q) || normalizar(u.correo).includes(q),
  );
  const base = tamano === "all" ? coinciden.length : Number(tamano);
  const mostrados = Math.min(mostrarN ?? base, coinciden.length);
  const restan = coinciden.length - mostrados;

  return (
    <section>
      <p className="muted">{t("usrIntro")}</p>

      <Tarjeta relleno style={{ marginBottom: 12 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 12,
            alignItems: "end",
          }}
        >
          <Campo
            etiqueta={t("usrSearch")}
            type="search"
            autoComplete="off"
            placeholder={t("usrSearchPh")}
            value={consulta}
            onChange={(e) => {
              setConsulta(e.target.value);
              setMostrarN(null);
            }}
          />
          <div className="field">
            <label htmlFor={idTamano}>{t("usrShow")}</label>
            <select
              id={idTamano}
              value={tamano}
              onChange={(e) => {
                setTamano(e.target.value as Tamano);
                setMostrarN(null);
              }}
            >
              {TAMANOS.map((x) => (
                <option key={x} value={x}>
                  {x === "all" ? t("usrAll") : x}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Tarjeta>

      <Tarjeta className="table-wrap" tabIndex={0} role="region" aria-label={t("title_users")}>
        <table>
          <thead>
            <tr>
              <th>{t("colName")}</th>
              <th>{t("email")}</th>
              <th>{t("usrRole")}</th>
              <th>{t("colStatus")}</th>
              <th>{t("usr2fa")}</th>
              <th>{t("usrLast")}</th>
              <th>
                <span className="sin-ver">{t("colActions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {coinciden.slice(0, mostrados).map((u) => (
              <tr key={u.id}>
                <td>
                  <b>{u.nombre}</b>
                </td>
                <td className="muted">{u.correo}</td>
                <td>{textoRol(u.rol, u.permisos, u.caducaRol)}</td>
                <td>
                  <Etiqueta estado={u.estado === "active" ? "online" : "rejected"}>
                    {t(
                      u.estado === "active"
                        ? "usrActive"
                        : u.estado === "blocked"
                          ? "usrBlocked"
                          : "usrSuspended",
                    )}
                  </Etiqueta>
                  {/* Aviso (no medida): coincidencia de IP con una cuenta penalizada, sin revisar. */}
                  {u.senalesPendientes > 0 && (
                    <>
                      {" "}
                      <Etiqueta estado="pending_approval">{t("usrEvasion")}</Etiqueta>
                    </>
                  )}
                </td>
                <td>
                  {/* Cómo protege la cuenta: aplicación (factor fuerte) o código por correo (más débil). */}
                  {u.metodo2FA === "totp" ? (
                    <Etiqueta estado="online">{t("usr2faApp")}</Etiqueta>
                  ) : u.metodo2FA === "email" ? (
                    <Etiqueta estado="pending_approval">{t("usr2faEmail")}</Etiqueta>
                  ) : (
                    <span className="muted">{t("usr2faNone")}</span>
                  )}
                </td>
                <td className="muted">{ultimaConexion(u.ultimaConexion)}</td>
                <td>
                  {/* El titular no se modifica desde aquí. */}
                  {u.rol !== "owner" && (
                    <Boton
                      pequeno
                      onClick={() => setGestionando(u)}
                      aria-label={`${t(puedeGestionar ? "usrManage" : "usrView")}: ${u.nombre}`}
                    >
                      {t(puedeGestionar ? "usrManage" : "usrView")}
                    </Boton>
                  )}
                </td>
              </tr>
            ))}
            {coinciden.length === 0 && (
              <tr>
                <td colSpan={7} className="empty">
                  {t("usrNone")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Tarjeta>

      <p className="muted small" role="status" aria-live="polite" style={{ margin: "8px 0" }}>
        {t("usrCount", { a: mostrados, b: coinciden.length })}
      </p>
      {restan > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Boton onClick={() => setMostrarN(mostrados + Math.max(base, 1))}>
            {t("usrMore", { n: Math.min(Math.max(base, 1), restan) })}
          </Boton>
          <Boton onClick={() => setMostrarN(coinciden.length)}>
            {t("usrShowAll", { n: coinciden.length })}
          </Boton>
        </div>
      )}
      <p className="muted small" style={{ marginTop: 12 }}>
        {t("usrPrivacy")}
      </p>

      <ModalGestionarUsuario
        usuario={gestionando}
        onCerrar={() => setGestionando(null)}
        onGuardado={(guardado) => {
          // Se sustituye la cuenta en la lista y se cierra la ventana.
          setUsuarios((lista) => lista?.map((u) => (u.id === guardado.id ? guardado : u)) ?? lista);
          setGestionando(null);
        }}
        onMedida={(id, res) => {
          // Borrada: sale de la lista y se cierra la ficha. Si no, se actualizan estado y avisos.
          if (res.estado === "deleted") {
            setUsuarios((lista) => lista?.filter((u) => u.id !== id) ?? lista);
            setGestionando(null);
          } else {
            const estado = res.estado;
            setUsuarios(
              (lista) =>
                lista?.map((u) => (u.id === id ? { ...u, estado, avisos: res.avisos } : u)) ??
                lista,
            );
            setGestionando((g) => (g && g.id === id ? { ...g, estado, avisos: res.avisos } : g));
          }
        }}
        onSenales={(id, pendientes) =>
          setUsuarios(
            (lista) =>
              lista?.map((u) => (u.id === id ? { ...u, senalesPendientes: pendientes } : u)) ??
              lista,
          )
        }
        ultimaConexion={ultimaConexion}
        bajaPrevista={bajaPrevista}
      />
    </section>
  );
}
