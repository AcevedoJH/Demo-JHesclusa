/**
 * SAMPLE invitations (mock). It reproduces the rules:
 *  - the link and code expire in 1–7 days (chosen by the owner),
 *  - the code is shown ONLY once (on creating or regenerating) and is never stored in the list,
 *  - maximum 10 pending invitations and 3 sends per invitation,
 *  - resend, regenerate and revoke only apply to pending ones; delete, only to revoked or expired ones,
 *  - one can invite as a regular user or as an administrator with permissions (the permission takes
 *    effect when the person signs up and enables two-step verification),
 *  - `bloqueado@ejemplo.com` is the email of a previously deleted account. Inviting it gives `correo_bloqueado`
 *    WITH the category and date (in the demo one is always the owner), and the owner can lift the block.
 */
import { expandirPermisos } from "@/lib/permisos";
import { ErrorFuente } from "../errores";
import type { FuenteInvitaciones } from "../fuente";
import type { Invitacion } from "../tipos";
import { correoValido } from "@/lib/validaciones";
import { sumarDias } from "@/lib/fechas";
import { LATENCIA_MS } from "./datosDemo";

export const MAX_PENDIENTES = 10;
export const MAX_ENVIOS = 3;
/** Blocked sample email (account deleted for fraud) to see the lift-block button. */
export const CORREO_BLOQUEADO_DEMO = "bloqueado@ejemplo.com";

export interface OpcionesInvitacionesMock {
  latenciaMs?: number;
  /** Injectable clock so tests have fixed dates. */
  ahora?: () => Date;
}

/** Letters and digits without confusions (no 0/O or 1/I) so the code can be dictated. */
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Code in the format JAH-XXXX-XXXX, random (on the real server, cryptographically secure). */
function nuevoCodigo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const letras = Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("");
  return `JAH-${letras.slice(0, 4)}-${letras.slice(4)}`;
}

export function crearFuenteInvitacionesMock(
  opciones: OpcionesInvitacionesMock = {},
): FuenteInvitaciones {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  let contador = 3;
  // Blocked emails (on the real server only the fingerprint is stored). Compared in lowercase and without spaces.
  const bloqueados = new Map<string, { categoria: string; desde: string }>([
    [CORREO_BLOQUEADO_DEMO, { categoria: "fraud", desde: sumarDias(reloj(), -20) }],
  ]);
  const clave = (correo: string) => correo.trim().toLowerCase();

  const base = { nota: "", rol: "user" as const, permisos: [], caducaRol: null };
  const invitaciones: Invitacion[] = [
    { ...base, id: "i-1", correo: "ana@ejemplo.com", estado: "pending", caduca: sumarDias(reloj(), 3), envios: 1 },
    { ...base, id: "i-2", correo: "luis@ejemplo.com", estado: "used", caduca: sumarDias(reloj(), -2), envios: 1 },
    { ...base, id: "i-3", correo: "marta@ejemplo.com", estado: "expired", caduca: sumarDias(reloj(), -7), envios: 2 },
  ]; // prettier-ignore

  /** Finds a PENDING invitation (the others admit no actions → state error). */
  function pendiente(id: string): Invitacion {
    const inv = invitaciones.find((x) => x.id === id);
    if (!inv) throw new ErrorFuente("no_existe");
    if (inv.estado !== "pending") throw new ErrorFuente("estado");
    return inv;
  }

  return {
    async listar() {
      await esperar();
      const usadas = invitaciones.filter((x) => x.estado === "used").length;
      // +1 = the owner themself (counts as an active user).
      return { invitaciones: structuredClone(invitaciones), usuariosActivos: usadas + 1 };
    },

    async crear(s) {
      await esperar();
      if (!correoValido(s.correo) || !Number.isInteger(s.dias) || s.dias < 1 || s.dias > 7) {
        throw new ErrorFuente("validacion");
      }
      if (s.rol === "admin") {
        if (s.permisos.length === 0) throw new ErrorFuente("validacion");
        const fechaValida =
          s.caducaRol === null ||
          (!Number.isNaN(Date.parse(s.caducaRol)) && Date.parse(s.caducaRol) > reloj().getTime());
        if (!fechaValida) throw new ErrorFuente("validacion");
      }
      if (invitaciones.filter((x) => x.estado === "pending").length >= MAX_PENDIENTES) {
        throw new ErrorFuente("limite");
      }
      const bloqueo = bloqueados.get(clave(s.correo));
      if (bloqueo) throw new ErrorFuente("correo_bloqueado", { bloqueo: { ...bloqueo } });
      contador += 1;
      const invitacion: Invitacion = {
        id: `i-${contador}`,
        correo: s.correo.trim(),
        nota: s.nota.trim(),
        estado: "pending",
        caduca: sumarDias(reloj(), s.dias),
        envios: 1,
        rol: s.rol,
        permisos: s.rol === "admin" ? expandirPermisos(s.permisos) : [],
        caducaRol: s.rol === "admin" ? s.caducaRol : null,
      };
      invitaciones.unshift(invitacion);
      return { invitacion: structuredClone(invitacion), codigo: nuevoCodigo(), enlace: null };
    },

    async reenviar(id) {
      await esperar();
      const inv = pendiente(id);
      if (inv.envios >= MAX_ENVIOS) throw new ErrorFuente("limite");
      inv.envios += 1;
      return { invitacion: structuredClone(inv), enlace: null };
    },

    async regenerar(id) {
      await esperar();
      const inv = pendiente(id);
      // The previous code stops being valid (on the real server, only its fingerprint is stored).
      return { invitacion: structuredClone(inv), codigo: nuevoCodigo(), enlace: null };
    },

    async revocar(id) {
      await esperar();
      const inv = pendiente(id);
      inv.estado = "revoked";
      return structuredClone(inv);
    },

    async borrar(id) {
      await esperar();
      const i = invitaciones.findIndex((x) => x.id === id);
      const inv = invitaciones[i];
      if (!inv) throw new ErrorFuente("no_existe");
      // All but pending ones (that one is revoked first: it would still allow signing up).
      if (inv.estado === "pending") throw new ErrorFuente("estado");
      invitaciones.splice(i, 1);
    },

    async desbloquearCorreo(correo, motivo, contrasena) {
      await esperar();
      if (contrasena.length === 0 || contrasena === "incorrecta") throw new ErrorFuente("clave");
      const largo = motivo.trim().length;
      if (largo < 10 || largo > 500) throw new ErrorFuente("validacion");
      if (!bloqueados.delete(clave(correo))) throw new ErrorFuente("no_existe");
    },
  };
}
