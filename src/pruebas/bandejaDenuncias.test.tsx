// Bandeja de denuncias del titular (BE-17; DSA art. 16) con la fuente de ejemplo.
import { describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Denuncias } from "@/componentes/administracion/Denuncias";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import { ProveedorDatos } from "@/datos/fuente";
import { TITULAR_PRUEBA } from "./usuariosPrueba";
import { crearFuenteDatosMock } from "@/datos/mock";
import { crearFuenteBandejaDenunciasMock } from "@/datos/mock/bandejaDenuncias";

function renderizar() {
  return render(
    <Proveedores usuarioInicial={TITULAR_PRUEBA}>
      <ProveedorDatos fuente={crearFuenteDatosMock(0)}>
        <Denuncias />
      </ProveedorDatos>
    </Proveedores>,
  );
}

describe("fuente de ejemplo", () => {
  const nueva = () => crearFuenteBandejaDenunciasMock({ latenciaMs: 0 });

  it("ordena: abuso infantil primero, abiertas antes que cerradas", async () => {
    const l = await nueva().listar();
    expect(l.map((d) => d.referencia)).toEqual([
      "DEN-5RT6WC",
      "DEN-3XH82P",
      "DEN-7K4Q9M",
      "DEN-9B2NQ4",
    ]);
  });

  it("recibida → revisión → cerrada; cerrar exige decisión motivada; una cerrada no se reabre", async () => {
    const f = nueva();
    expect((await f.decidir("d-1", "under_review")).denuncia.estado).toBe("under_review");
    await expect(f.decidir("d-1", "resolved", "corto")).rejects.toMatchObject({
      codigo: "validacion",
    });
    const r = await f.decidir("d-1", "resolved", "Hemos retirado el contenido.");
    expect(r).toMatchObject({ avisado: true, denuncia: { estado: "resolved" } });
    await expect(f.decidir("d-1", "under_review")).rejects.toMatchObject({ codigo: "estado" });
    await expect(f.decidir("nada", "under_review")).rejects.toMatchObject({ codigo: "no_existe" });
  });

  it("sin correo de quien avisó (abuso infantil) no hay aviso", async () => {
    const r = await nueva().decidir("d-3", "resolved", "Comunicado a la autoridad.");
    expect(r.avisado).toBe(false);
  });
});

describe("pantalla Denuncias", () => {
  it("lista las denuncias y las de abuso infantil llevan etiqueta", async () => {
    renderizar();
    expect(await screen.findByText("DEN-5RT6WC")).toBeInTheDocument();
    expect(screen.getAllByText("Abuso infantil").length).toBeGreaterThan(0);
    expect(screen.getByText("Resuelta")).toBeInTheDocument();
  });

  it("revisar: pasa a revisión, exige decisión para cerrar y al resolver cambia el estado", async () => {
    const u = userEvent.setup();
    renderizar();
    await screen.findByText("DEN-7K4Q9M");
    await u.click(screen.getByRole("button", { name: "Revisar: DEN-7K4Q9M" }));
    const v = await screen.findByRole("dialog");
    await u.click(within(v).getByRole("button", { name: "Resolver" }));
    expect(
      await within(v).findByText("Escribe la decisión motivada (mínimo 10 caracteres)."),
    ).toBeInTheDocument();
    await u.click(within(v).getByRole("button", { name: "Pasar a revisión" }));
    await waitFor(() =>
      expect(within(v).queryByRole("button", { name: "Pasar a revisión" })).toBeNull(),
    );
    await u.type(within(v).getByLabelText(/Decisión motivada/), "Hemos retirado la publicación.");
    await u.click(within(v).getByRole("button", { name: "Resolver" }));
    // Cerrada: se ve la decisión comunicada y ya no hay botones de decidir.
    expect(await within(v).findByText("Hemos retirado la publicación.")).toBeInTheDocument();
    expect(within(v).queryByRole("button", { name: "Resolver" })).toBeNull();
  });
});
