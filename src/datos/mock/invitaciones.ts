/**
 * Invitaciones de EJEMPLO (mock). Reproduce las reglas del doc 23 §2:
 *  - el enlace y el código caducan en 1–7 días (lo elige el titular),
 *  - el código se muestra UNA sola vez (al crear o regenerar) y nunca se guarda en la lista,
 *  - máximo 10 invitaciones pendientes y 3 envíos por invitación,
 *  - reenviar, regenerar y revocar solo valen para las pendientes; borrar, solo para las revocadas o caducadas,
 *  - se puede invitar como usuario normal o como administrador con permisos (el permiso entra en
 *    vigor cuando la persona se registra y activa la verificación en dos pasos, doc 20 §3.10),
 *  - BE-16 bis: `bloqueado@ejemplo.com` es un correo de una cuenta borrada antes. Invitarlo da `correo_bloqueado`
 *    CON la categoría y la fecha (en la demo se es siempre el titular), y el titular puede levantar el bloqueo.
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
/** Correo de ejemplo bloqueado (cuenta borrada por fraude) para ver el botón de levantar el bloqueo. */
export const CORREO_BLOQUEADO_DEMO = "bloqueado@ejemplo.com";

export interface OpcionesInvitacionesMock {
  latenciaMs?: number;
  /** Reloj inyectable para que las pruebas tengan fechas fijas. */
  ahora?: () => Date;
}

/** Letras y cifras sin confusiones (sin 0/O ni 1/I) para que el código se pueda dictar. */
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Código con el formato JAH-XXXX-XXXX, aleatorio (en el servidor real, criptográficamente seguro). */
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
  // Correos bloqueados (en el servidor real solo se guarda la huella). Se compara en minúsculas y sin espacios.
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

  /** Busca una invitación PENDIENTE (las demás no admiten acciones → error de estado). */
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
      // +1 = el propio titular (cuenta como usuario activo).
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
      // El código anterior deja de valer (en el servidor real, solo se guarda su huella).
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
      // Todas menos la pendiente (esa se revoca primero: aún permitiría registrarse).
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
