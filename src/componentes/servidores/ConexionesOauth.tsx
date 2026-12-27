"use client";

/**
 * Agent connections through OAuth (ChatGPT…). They appear in "Tokens and connection", next to the tokens:
 * an application you gave access to ONE server from its consent screen. You see who, which server,
 * with what permissions and when it was last used; "Revoke" cuts access at once and, once revoked, "Delete" removes it from the list. If the OAuth server is
 * off (the default) and there is nothing to show, the section does not appear.
 */
import { useEffect, useState } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { useAviso } from "@/componentes/ui/Avisos";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { ModalConfirmar } from "@/componentes/ui/ModalConfirmar";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import type { ConexionOauth } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import { useTexto } from "@/i18n/proveedor";
import { useHace } from "./useHace";

export function ConexionesOauth() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const { hace } = useHace();
  const [estado, setEstado] = useState<{ activo: boolean; items: ConexionOauth[] } | null>(null);
  const [error, setError] = useState(false);
  const [intento, setIntento] = useState(0);
  const [aRevocar, setARevocar] = useState<ConexionOauth | null>(null);

  useEffect(() => {
    let activo = true;
    datos.oauth.conexiones().then(
      (r) => {
        if (activo) setEstado(r);
      },
      () => {
        if (activo) setError(true);
      },
    );
    return () => {
      activo = false;
    };
  }, [datos, intento]);

  async function revocar(c: ConexionOauth) {
    try {
      await datos.oauth.revocar(c.id);
      const r = await datos.oauth.conexiones();
      setEstado(r);
      avisar(t("oauthConnRevoked"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }

  async function borrar(id: string) {
    try {
      await datos.oauth.borrar(id);
      setEstado((e) => (e ? { ...e, items: e.items.filter((x) => x.id !== id) } : e));
      avisar(t("oauthConnDeleted"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }

  if (error)
    return (
      <ErrorCarga
        mensaje="oauthConnLoadErr"
        error={error}
        onReintentar={() => {
          setError(false);
          setIntento((n) => n + 1);
        }}
      />
    );
  // Off and with no history: nothing is shown (no point announcing a feature that is not active).
  if (estado !== null && !estado.activo && estado.items.length === 0) return null;

  const permisos = (c: ConexionOauth) =>
    c.alcances
      .map((a) =>
        a === "mcp:read" ? t("oauthPermRead") : a === "mcp:propose" ? t("oauthPermPropose") : null,
      )
      .filter(Boolean)
      .join(" · ");

  return (
    <Tarjeta relleno style={{ marginBottom: 16 }}>
      <h2 style={{ margin: 0 }}>{t("oauthConnTitle")}</h2>
      <p className="muted small" style={{ margin: "2px 0 8px" }}>
        {t("oauthConnDesc")}
      </p>
      {estado === null ? (
        <p className="muted" role="status">
          {t("cargando")}
        </p>
      ) : estado.items.length === 0 ? (
        <p className="muted small">{t("oauthConnEmpty")}</p>
      ) : (
        <div className="table-wrap" tabIndex={0} role="region" aria-label={t("oauthConnTitle")}>
          <table>
            <thead>
              <tr>
                <th>{t("oauthConnApp")}</th>
                <th>{t("oauthConnServer")}</th>
                <th>{t("oauthConnPerms")}</th>
                <th>{t("colLastUse")}</th>
                <th>{t("colStatus")}</th>
                <th>
                  <span className="sin-ver">{t("colActions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {estado.items.map((c) => (
                <tr key={c.id}>
                  <td>
                    <b>{c.aplicacion}</b>
                    <span className="small muted" style={{ display: "block" }}>
                      {c.dominio}
                    </span>
                  </td>
                  <td>{c.servidorNombre}</td>
                  <td>{permisos(c)}</td>
                  <td className="muted">{c.ultimoUso ? hace(c.ultimoUso) : t("never")}</td>
                  <td>
                    <Etiqueta estado={c.revocadaEn ? "rejected" : "online"}>
                      {t(c.revocadaEn ? "revoked" : "active")}
                    </Etiqueta>
                    {c.revocadaEn && (
                      <span className="small muted" style={{ display: "block" }}>
                        {t("oauthConnRevokedOn", {
                          fecha: new Date(c.revocadaEn).toLocaleDateString(),
                        })}
                      </span>
                    )}
                  </td>
                  <td>
                    {!c.revocadaEn && (
                      <Boton
                        pequeno
                        variante="danger"
                        onClick={() => setARevocar(c)}
                        aria-label={`${t("revoke")}: ${c.aplicacion} → ${c.servidorNombre}`}
                      >
                        {t("revoke")}
                      </Boton>
                    )}
                    {c.revocadaEn && (
                      <Boton
                        pequeno
                        variante="danger"
                        onClick={() => void borrar(c.id)}
                        aria-label={`${t("oauthConnDelete")}: ${c.aplicacion} → ${c.servidorNombre}`}
                      >
                        {t("oauthConnDelete")}
                      </Boton>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* Revoking cuts an application's access: it is always confirmed (no "do not ask again"). */}
      <ModalConfirmar
        abierto={aRevocar !== null}
        titulo={t("oauthConnRevokeTitle")}
        textoAccion={t("revoke")}
        conCasilla={false}
        onCerrar={() => setARevocar(null)}
        onConfirmar={() => {
          const c = aRevocar;
          setARevocar(null);
          if (c) void revocar(c);
        }}
      >
        <p className="small">
          {t("oauthConnRevokeText", {
            app: aRevocar?.aplicacion ?? "",
            server: aRevocar?.servidorNombre ?? "",
          })}
        </p>
      </ModalConfirmar>
    </Tarjeta>
  );
}
