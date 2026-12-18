"use client";

/**
 * "Invitations" screen (the owner and administrators with the invite permission).
 * Sign-up is by invitation ONLY: a link sent by email and a code that the inviter
 * delivers through another channel. From here one invites (with an expiry of 1 to 7 days and account type),
 * resends the link (maximum 3 times), regenerates the code and revokes.
 */
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { claveDeError } from "@/i18n/errores";
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Etiqueta, type EstadoEtiqueta } from "@/componentes/ui/Etiqueta";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { ModalConfirmar } from "@/componentes/ui/ModalConfirmar";
import { useConfirmaciones } from "@/componentes/cuenta/useConfirmaciones";
import { ErrorFuente } from "@/datos/errores";
import { useUsuarioActual } from "@/datos/sesion";
import { cumple } from "@/lib/permisos";
import { useDatos } from "@/datos/fuente";
import type { EstadoInvitacion, Invitacion, ListaInvitaciones } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { ModalCodigoInvitacion } from "./ModalCodigoInvitacion";
import { ModalInvitar } from "./ModalInvitar";
import { useTextoRol } from "./useTextoRol";

/** Beta caps. */
const MAX_PENDIENTES = 10;
const MAX_ENVIOS = 3;

const TEXTO_ESTADO: Record<EstadoInvitacion, ClaveTexto> = {
  pending: "invPending",
  used: "invUsed",
  expired: "invExpired",
  revoked: "invRevoked",
};
const COLOR_ESTADO: Record<EstadoInvitacion, EstadoEtiqueta> = {
  pending: "pending_approval",
  used: "online",
  expired: "offline",
  revoked: "rejected",
};

export function Invitaciones() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const textoRol = useTextoRol();
  // "Invite only" creates and resends; regenerating the code, revoking and deleting require "invite and manage".
  const yo = useUsuarioActual();
  const puedeGestionar = !!yo && cumple(yo, "invitations_manage");
  const [lista, setLista] = useState<ListaInvitaciones | null>(null);
  const [error, setError] = useState<unknown>(false);
  const [intento, setIntento] = useState(0);
  const [invitando, setInvitando] = useState(false);
  // Code shown once (on creating or regenerating) and that window's success notice.
  const [codigo, setCodigo] = useState<{
    valor: string | null;
    enlace: string | null;
    mensaje: ClaveTexto;
  } | null>(null);

  useEffect(() => {
    let activo = true;
    datos.invitaciones
      .listar()
      .then((l) => {
        if (activo) setLista(l);
      })
      .catch((err) => {
        if (activo) setError(err);
      });
    return () => {
      activo = false;
    };
  }, [datos, intento]);

  /** Asks for the list again (to update counters and states after an action). */
  // Invitation about to be revoked (awaiting the second confirmation).
  const [aRevocar, setARevocar] = useState<Invitacion | null>(null);
  // Dead invitation about to be deleted for good (it always asks for confirmation: it cannot be undone).
  const [aBorrar, setABorrar] = useState<Invitacion | null>(null);
  const { pedir, noVolverAPreguntar } = useConfirmaciones();

  /** Revokes the invitation (after confirming, or directly if the person disabled that). */
  const revocar = (i: Invitacion) =>
    accion(async () => {
      await datos.invitaciones.revocar(i.id);
      avisar(t("invRevokedToast"));
    });

  const recargar = () => datos.invitaciones.listar().then(setLista, () => setError(true));

  const pendientes = lista?.invitaciones.filter((i) => i.estado === "pending").length ?? 0;

  function abrirInvitar() {
    if (pendientes >= MAX_PENDIENTES) return avisar(t("invLimit"));
    setInvitando(true);
  }

  /** Runs an action on an invitation and translates errors into an understandable notice. */
  async function accion(hacer: () => Promise<void>) {
    try {
      await hacer();
      await recargar();
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "limite") avisar(t("errResendLimit"));
      else if (err instanceof ErrorFuente && err.codigo === "estado") {
        avisar(t("errState"));
        await recargar();
      } else avisar(t(claveDeError(err)));
    }
  }

  if (error)
    return (
      <ErrorCarga
        mensaje="invLoadErr"
        error={error}
        onReintentar={() => {
          setError(false);
          setIntento((n) => n + 1);
        }}
      />
    );
  if (lista === null) {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }

  return (
    <section>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <p className="muted" style={{ margin: 0 }}>
          {t("invIntro")}
        </p>
        <Boton variante="primary" onClick={abrirInvitar}>
          {t("invNew")}
        </Boton>
      </div>

      <Tarjeta className="table-wrap" tabIndex={0} role="region" aria-label={t("title_invites")}>
        <table>
          <thead>
            <tr>
              <th>{t("email")}</th>
              <th>{t("usrRole")}</th>
              <th>{t("colStatus")}</th>
              <th>{t("invExpires")}</th>
              <th>{t("invSent")}</th>
              <th>
                <span className="sin-ver">{t("colActions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lista.invitaciones.map((i) => (
              <tr key={i.id}>
                <td>
                  <b>{i.correo}</b>
                  {i.nota && <div className="muted small">{i.nota}</div>}
                </td>
                <td className="small">{textoRol(i.rol, i.permisos, i.caducaRol)}</td>
                <td>
                  <Etiqueta estado={COLOR_ESTADO[i.estado]}>{t(TEXTO_ESTADO[i.estado])}</Etiqueta>
                </td>
                <td className="muted">{i.caduca}</td>
                <td className="muted">
                  {i.envios}/{MAX_ENVIOS}
                </td>
                <td>
                  {/* Only pending ones admit actions. */}
                  {i.estado === "pending" && (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <Boton
                        pequeno
                        aria-label={t("invActionsFor", {
                          accion: t("invResend"),
                          correo: i.correo,
                        })}
                        onClick={() =>
                          accion(async () => {
                            const r = await datos.invitaciones.reenviar(i.id);
                            // Without an email service, the new link is handed to the owner.
                            if (r.enlace !== null)
                              setCodigo({
                                valor: null,
                                enlace: r.enlace,
                                mensaje: "invResentToast",
                              });
                            else avisar(t("invResentToast"));
                          })
                        }
                      >
                        {t("invResend")}
                      </Boton>
                      {puedeGestionar && (
                        <>
                          <Boton
                            pequeno
                            aria-label={t("invActionsFor", {
                              accion: t("invRegen"),
                              correo: i.correo,
                            })}
                            onClick={() =>
                              accion(async () => {
                                const r = await datos.invitaciones.regenerar(i.id);
                                setCodigo({
                                  valor: r.codigo,
                                  enlace: null,
                                  mensaje: "invRegenToast",
                                });
                              })
                            }
                          >
                            {t("invRegen")}
                          </Boton>
                          <Boton
                            pequeno
                            variante="danger"
                            aria-label={t("invActionsFor", {
                              accion: t("invRevoke"),
                              correo: i.correo,
                            })}
                            onClick={() =>
                              pedir("revocarInvitacion") ? setARevocar(i) : revocar(i)
                            }
                          >
                            {t("invRevoke")}
                          </Boton>
                        </>
                      )}
                    </div>
                  )}
                  {/* Revoked, expired and used ones: they can only be deleted (clean up the list). They are not reactivated. */}
                  {i.estado !== "pending" && puedeGestionar && (
                    <Boton
                      pequeno
                      variante="danger"
                      aria-label={t("invActionsFor", { accion: t("invDelete"), correo: i.correo })}
                      onClick={() => setABorrar(i)}
                    >
                      {t("invDelete")}
                    </Boton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Tarjeta>
      <p className="muted small" role="status" aria-live="polite">
        {t("invCaps", { u: lista.usuariosActivos, p: pendientes })}
      </p>

      <ModalInvitar
        abierto={invitando}
        onCerrar={() => setInvitando(false)}
        onCreada={(r) => {
          setInvitando(false);
          setCodigo({
            valor: r.codigo,
            enlace: r.enlace,
            mensaje: r.enlace === null ? "invSentOk" : "invCreatedNoMail",
          });
          void recargar();
        }}
      />
      {/* Second confirmation on revoking; the checkbox disables it (remembered in the settings). */}
      <ModalConfirmar
        abierto={aRevocar !== null}
        titulo={t("confRevokeInvTitle")}
        textoAccion={t("invRevoke")}
        onCerrar={() => setARevocar(null)}
        onConfirmar={(noVolver) => {
          const inv = aRevocar;
          setARevocar(null);
          if (noVolver) void noVolverAPreguntar("revocarInvitacion");
          if (inv) void revocar(inv);
        }}
      >
        <p className="small">{t("confRevokeInvText", { correo: aRevocar?.correo ?? "" })}</p>
      </ModalConfirmar>
      {/* Deleting for good cannot be undone: no "do not ask again" checkbox. */}
      <ModalConfirmar
        abierto={aBorrar !== null}
        titulo={t("confDeleteInvTitle")}
        textoAccion={t("invDelete")}
        conCasilla={false}
        onCerrar={() => setABorrar(null)}
        onConfirmar={() => {
          const inv = aBorrar;
          setABorrar(null);
          if (inv)
            void accion(async () => {
              await datos.invitaciones.borrar(inv.id);
              avisar(t("invDeletedToast"));
            });
        }}
      >
        <p className="small">{t("confDeleteInvText", { correo: aBorrar?.correo ?? "" })}</p>
      </ModalConfirmar>
      <ModalCodigoInvitacion
        contenido={codigo === null ? null : { codigo: codigo.valor, enlace: codigo.enlace }}
        mensaje={codigo?.mensaje ?? "invSentOk"}
        onCerrar={() => setCodigo(null)}
      />
    </section>
  );
}
