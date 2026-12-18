/**
 * Bandeja de denuncias de EJEMPLO (mock; BE-17, doc 11 §8, DSA art. 16). Mismas reglas que el servidor:
 * recibida → en revisión → resuelta o rechazada (final); cerrar exige una decisión motivada de 10 a 1000 caracteres;
 * las abiertas y las de abuso sexual infantil salen primero. Los casos son ficticios.
 */
import { ErrorFuente } from "../errores";
import type { FuenteBandejaDenuncias } from "../fuente";
import type { DenunciaRecibida } from "../tipos";
import { LATENCIA_MS } from "./datosDemo";

export interface OpcionesBandejaDenunciasMock {
  latenciaMs?: number;
  ahora?: () => Date;
}

const DIA = 86_400_000;

export function crearFuenteBandejaDenunciasMock(
  opciones: OpcionesBandejaDenunciasMock = {},
): FuenteBandejaDenuncias {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  const hace = (dias: number) => new Date(reloj().getTime() - dias * DIA).toISOString();

  const base = { decididaEn: null, decision: null } as const;
  const lista: DenunciaRecibida[] = [
    {
      ...base,
      id: "d-1",
      referencia: "DEN-7K4Q9M",
      contenido: "Publicación con datos personales de una persona concreta.",
      ubicacion: "https://ejemplo.com/p/123",
      motivo: "Publica el teléfono y la dirección de alguien sin su consentimiento.",
      nombre: "Marta López",
      correo: "marta@ejemplo.com",
      contestable: true,
      abusoInfantil: false,
      estado: "received",
      recibidaEn: hace(2),
    },
    {
      ...base,
      id: "d-2",
      referencia: "DEN-3XH82P",
      contenido: "Mensaje que suplanta a un banco.",
      ubicacion: "https://ejemplo.com/p/77",
      motivo: "Parece un intento de estafa (phishing).",
      nombre: "Jorge Ruiz",
      correo: "jorge@ejemplo.com",
      contestable: true,
      abusoInfantil: false,
      estado: "under_review",
      recibidaEn: hace(6),
    },
    {
      ...base,
      id: "d-3",
      referencia: "DEN-5RT6WC",
      contenido: "Contenido que debe revisarse con urgencia.",
      ubicacion: "https://ejemplo.com/p/9",
      motivo: "Aviso de abuso sexual infantil.",
      nombre: null,
      correo: null,
      contestable: false,
      abusoInfantil: true,
      estado: "received",
      recibidaEn: hace(1),
    },
    {
      id: "d-4",
      referencia: "DEN-9B2NQ4",
      contenido: "Imagen sin permiso.",
      ubicacion: "https://ejemplo.com/p/5",
      motivo: "Usa una fotografía de mi propiedad.",
      nombre: "Eva Soto",
      correo: "eva@ejemplo.com",
      contestable: true,
      abusoInfantil: false,
      estado: "resolved",
      recibidaEn: hace(30),
      decididaEn: hace(28),
      decision: "Hemos retirado la imagen y avisado a la persona responsable.",
    },
  ];

  const ordenar = (d: DenunciaRecibida[]) =>
    [...d].sort((a, b) => {
      const ca = a.estado === "resolved" || a.estado === "rejected";
      const cb = b.estado === "resolved" || b.estado === "rejected";
      if (ca !== cb) return ca ? 1 : -1;
      if (a.abusoInfantil !== b.abusoInfantil) return a.abusoInfantil ? -1 : 1;
      return Date.parse(a.recibidaEn) - Date.parse(b.recibidaEn);
    });

  return {
    async listar() {
      await esperar();
      return structuredClone(ordenar(lista));
    },
    async decidir(id, estado, decision) {
      await esperar();
      const d = lista.find((x) => x.id === id);
      if (!d) throw new ErrorFuente("no_existe");
      const cerrada = d.estado === "resolved" || d.estado === "rejected";
      const permitido = !cerrada && (estado === "under_review" ? d.estado === "received" : true);
      if (!permitido) throw new ErrorFuente("estado");
      const texto = decision?.trim() ?? "";
      if (estado !== "under_review" && (texto.length < 10 || texto.length > 1000))
        throw new ErrorFuente("validacion");
      d.estado = estado;
      if (estado !== "under_review") {
        d.decision = texto;
        d.decididaEn = reloj().toISOString();
      }
      return {
        denuncia: structuredClone(d),
        avisado: estado !== "under_review" && d.correo !== null,
      };
    },
  };
}
