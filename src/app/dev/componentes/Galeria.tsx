"use client";

/** Contenido de la galería de componentes (ver page.tsx). Todo con datos de ejemplo. */
import { useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { Modal } from "@/componentes/ui/Modal";
import { Pestanas } from "@/componentes/ui/Pestanas";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { useTexto } from "@/i18n/proveedor";

/** Estados que se muestran como etiquetas (la clave de texto es «st_<estado>»). */
const ESTADOS = [
  "pending_approval",
  "pending",
  "processing",
  "published",
  "rejected",
  "failed",
] as const;

export function Galeria() {
  const t = useTexto();
  const avisar = useAviso();
  const [modalAbierto, setModalAbierto] = useState(false);
  const [pestana, setPestana] = useState<"pending_approval" | "pending" | "all">(
    "pending_approval",
  );

  return (
    <div className="galeria">
      <header className="topbar">
        <Marca />
        <Preferencias />
      </header>
      <h1>Galería de componentes (solo desarrollo)</h1>

      <section>
        <h2>Botones</h2>
        <div className="fila">
          <Boton>{t("cancel")}</Boton>
          <Boton variante="primary">{t("approve")}</Boton>
          <Boton variante="danger">{t("reject")}</Boton>
          <Boton pequeno>{t("explore")}</Boton>
          <Boton disabled>{t("save")}</Boton>
        </div>
      </section>

      <section>
        <h2>Etiquetas de estado</h2>
        <div className="fila">
          {ESTADOS.map((estado) => (
            <Etiqueta key={estado} estado={estado}>
              {t(`st_${estado}` as const)}
            </Etiqueta>
          ))}
          <Etiqueta estado="online" punto>
            {t("online")}
          </Etiqueta>
          <Etiqueta estado="offline" punto>
            {t("noResp")}
          </Etiqueta>
        </div>
      </section>

      <section>
        <h2>Alertas</h2>
        <Alerta tipo="warn">{t("tokenAlert").replace(/<[^>]+>/g, "")}</Alerta>
        <Alerta tipo="err">{t("regErrInvite")}</Alerta>
        <Alerta tipo="ok">{t("invSentOk")}</Alerta>
        <Alerta tipo="info">{t("catExternalNote")}</Alerta>
      </section>

      <section>
        <h2>Formularios</h2>
        <Tarjeta relleno>
          <div className="form">
            <Campo etiqueta={t("email")} type="email" ayuda={t("regInviteHint")} />
            <Campo etiqueta={t("password")} type="password" error={t("regErrFields")} />
            <Campo etiqueta={t("pubDate")} type="datetime-local" disabled />
          </div>
        </Tarjeta>
      </section>

      <section>
        <h2>Pestañas</h2>
        <Pestanas
          etiqueta={t("tabAll")}
          activa={pestana}
          onCambio={setPestana}
          pestanas={[
            { valor: "pending_approval", texto: t("tabPending") },
            { valor: "pending", texto: t("tabQueue") },
            { valor: "all", texto: t("tabAll") },
          ]}
        />
      </section>

      <section>
        <h2>Tabla</h2>
        <Tarjeta className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("colName")}</th>
                <th>{t("colType")}</th>
                <th>{t("colStatus")}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Instagram RecuperaFit</td>
                <td>approval-queue</td>
                <td>
                  <Etiqueta estado="online" punto>
                    {t("online")}
                  </Etiqueta>
                </td>
              </tr>
            </tbody>
          </table>
        </Tarjeta>
      </section>

      <section>
        <h2>Ventana modal y aviso emergente</h2>
        <div className="fila">
          <Boton onClick={() => setModalAbierto(true)}>{t("rjTitle")}</Boton>
          <Boton onClick={() => avisar(t("savedToast", { v: 2 }))}>{t("save")}</Boton>
        </div>
        <Modal abierto={modalAbierto} titulo={t("rjTitle")} onCerrar={() => setModalAbierto(false)}>
          <p className="muted small">{t("rjText")}</p>
          <div className="field">
            <label htmlFor="galeria-motivo">{t("rjLabel")}</label>
            <textarea id="galeria-motivo" maxLength={500} />
          </div>
          <div className="actions">
            <Boton onClick={() => setModalAbierto(false)}>{t("cancel")}</Boton>
            <Boton variante="danger" alFinal onClick={() => setModalAbierto(false)}>
              {t("reject")}
            </Boton>
          </div>
        </Modal>
      </section>

      <PieLegal />
    </div>
  );
}
