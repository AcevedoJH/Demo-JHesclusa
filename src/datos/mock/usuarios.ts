/**
 * SAMPLE users (mock) for the owner's "Users" screen. They are 41 fictitious accounts
 * (40 + the owner) to be able to try search and pagination. It reproduces the rules of
 * administrator management:
 *  - the owner cannot be modified,
 *  - an administrator needs at least one permission and two-step verification,
 *  - the role's expiry date, if given, must be in the future.
 */
import { expandirPermisos } from "@/lib/permisos";
import { ErrorFuente } from "../errores";
import type { FuenteUsuarios } from "../fuente";
import type {
  MedidaHistorial,
  PermisoAdmin,
  ResultadoMedida,
  SenalEvasion,
  SolicitudMedida,
  UsuarioListado,
} from "../tipos";
import { CATEGORIAS_MODERACION } from "@/lib/categoriasModeracion";
import { sumarDias } from "@/lib/fechas";
import { LATENCIA_MS } from "./datosDemo";

export interface OpcionesUsuariosMock {
  latenciaMs?: number;
  /** Injectable clock so tests have fixed dates. */
  ahora?: () => Date;
}

const NOMBRES = [
  "Ana",
  "Luis",
  "Marta",
  "Carlos",
  "Lucía",
  "Pablo",
  "Elena",
  "Diego",
  "Sara",
  "Jorge",
  "Irene",
  "Hugo",
  "Paula",
  "Óscar",
  "Nuria",
  "Álvaro",
  "Clara",
  "Raúl",
  "Teresa",
  "Iván",
];
const APELLIDOS = ["García", "López"];

/** Sample email from the name: without accents and in lowercase. */
function correoDe(nombre: string, apellido: string): string {
  const limpio = `${nombre}.${apellido}`.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return `${limpio.toLowerCase()}@ejemplo.com`;
}

export function crearFuenteUsuariosMock(opciones: OpcionesUsuariosMock = {}): FuenteUsuarios {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  const ahora = reloj();

  // Repeatable (non-random) data: the "last connection" goes from today to over a year ago.
  const usuarios: UsuarioListado[] = NOMBRES.flatMap((nombre, i) =>
    APELLIDOS.map((apellido, j) => {
      const n = i * 2 + j;
      return {
        id: `u-${n + 1}`,
        nombre: `${nombre} ${apellido}`,
        nombreCompleto: `${nombre} ${apellido}`,
        correo: correoDe(nombre, apellido),
        rol: "user" as const,
        permisos: [] as PermisoAdmin[],
        caducaRol: null,
        estado: n % 13 === 5 ? ("suspended" as const) : ("active" as const),
        avisos: 0,
        ultimaConexion: new Date(ahora.getTime() - ((n * 9) % 400) * 86_400_000).toISOString(),
        alta: sumarDias(ahora, -(60 + n * 7)),
        tiene2FA: n % 3 !== 0,
        // A few use the email code (only regular users can).
        metodo2FA: n % 3 === 0 ? null : n % 4 === 0 ? ("email" as const) : ("totp" as const),
        senalesPendientes: 0,
      };
    }),
  );
  // Two sample delegated administrators (one with an expiry) and the owner.
  Object.assign(usuarios[3], {
    rol: "admin",
    permisos: ["moderation_view", "moderation_manage"],
    caducaRol: new Date(ahora.getTime() + 60 * 86_400_000).toISOString(),
    tiene2FA: true, // whoever is an administrator already has two-step verification
    metodo2FA: "totp", // and with an app: email is not valid for administering
  });
  Object.assign(usuarios[8], {
    rol: "admin",
    permisos: ["invitations_send", "invitations_manage"],
    tiene2FA: true,
    metodo2FA: "totp",
  });
  usuarios.push({
    id: "u-titular",
    nombre: "Titular",
    correo: "titular@ejemplo.com",
    rol: "owner",
    permisos: [
      "users_view",
      "users_manage",
      "moderation_view",
      "moderation_manage",
      "invitations_send",
      "invitations_manage",
    ],
    caducaRol: null,
    estado: "active",
    avisos: 0,
    ultimaConexion: ahora.toISOString(),
    alta: "2026-01-10",
    tiene2FA: true,
    metodo2FA: "totp",
    senalesPendientes: 0,
  });

  /** Possible evasion signals per account (in memory). One sample, to see how it is shown. */
  const senales = new Map<string, SenalEvasion[]>([
    [
      "u-7",
      [
        {
          id: "s-1",
          nivel: "exact",
          momento: "register",
          medida: "m-demo",
          tipoMedida: "suspend",
          cuentaOrigen: "u-6",
          horasTrasMedida: 5,
          creadaEn: new Date(ahora.getTime() - 2 * 86_400_000).toISOString(),
          revisadaEn: null,
        },
      ],
    ],
  ]);
  const pendientes = (id: string) => (senales.get(id) ?? []).filter((x) => !x.revisadaEn).length;

  /** Measures history per account (in memory). */
  const historial = new Map<string, MedidaHistorial[]>();
  const CRITICAS = new Set<string>(
    CATEGORIAS_MODERACION.filter((c) => c.gravedad === "critical").map((c) => c.id),
  );
  const CATEGORIAS = new Set<string>(CATEGORIAS_MODERACION.map((c) => c.id));

  return {
    async registro(id) {
      await esperar();
      if (!usuarios.some((x) => x.id === id)) throw new ErrorFuente("no_existe");
      return [
        {
          id: `${id}-r2`,
          en: new Date(Date.now() - 3_600_000).toISOString(),
          accion: "acceso.login_fallido",
          actor: "unknown" as const,
          ip: "203.0.113.7",
          servidor: null,
          referencia: null,
          detalles: null,
        },
        {
          id: `${id}-r1`,
          en: new Date(Date.now() - 86_400_000).toISOString(),
          accion: "password.cambiar",
          actor: "self" as const,
          ip: "198.51.100.4",
          servidor: null,
          referencia: null,
          detalles: null,
        },
      ];
    },

    async ficha(id) {
      await esperar();
      const u = usuarios.find((x) => x.id === id);
      if (!u) throw new ErrorFuente("no_existe");
      return structuredClone({
        ...u,
        esUno: u.rol === "owner",
        gestionable: u.rol === "user",
        avisoInactividadEn: null,
        medidas: historial.get(id) ?? [],
        declaraciones: [],
        senales: senales.get(id) ?? [],
        contextoSenales: senales.has(id) ? { origenesDistintos: 1, invitadaPorMi: true } : null,
        senalesPendientes: pendientes(id),
      });
    },

    /**
     * The SAME rules as the server's engine (`moderacion/transiciones.ts`): suspend only from active; block
     * from suspended or, if critical, from active; reactivate with a warning up to the second; delete only if blocked.
     */
    async aplicarMedida(id, s: SolicitudMedida): Promise<ResultadoMedida> {
      await esperar();
      if (s.clave === "incorrecta") throw new ErrorFuente("clave");
      const u = usuarios.find((x) => x.id === id);
      if (!u) throw new ErrorFuente("no_existe");
      if (u.rol === "owner") throw new ErrorFuente("prohibido");
      const mal = (campo: string) =>
        new ErrorFuente("validacion", { problemas: [{ campo, codigo: "invalid" }] as never });
      if (s.tipo !== "reactivate" && !CATEGORIAS.has(s.categoria)) throw mal("category");
      if (s.tipo !== "delete" && (s.explicacion.trim().length < 20 || s.explicacion.length > 1500))
        throw mal("explanation");
      if (
        (s.tipo === "block" || s.tipo === "delete") &&
        s.confirmarCorreo.trim().toLowerCase() !== u.correo.toLowerCase()
      )
        throw mal("confirm_email");

      const antes = u.estado;
      let despues: UsuarioListado["estado"] | null = antes;
      if (s.tipo === "suspend") {
        if (antes !== "active") throw new ErrorFuente("estado");
        despues = "suspended";
      } else if (s.tipo === "block") {
        if (antes === "blocked") throw new ErrorFuente("estado");
        if (antes === "active" && !CRITICAS.has(s.categoria)) throw new ErrorFuente("estado");
        despues = "blocked";
      } else if (s.tipo === "reactivate") {
        if (antes === "active") throw new ErrorFuente("estado");
        if (s.resultado === "warn") {
          if (u.avisos >= 2) throw new ErrorFuente("estado"); // the third must be a block
          u.avisos += 1;
        }
        despues = "active";
      } else {
        if (antes !== "blocked") throw new ErrorFuente("estado");
        despues = null;
      }
      const linea: MedidaHistorial = {
        id: `m-${Date.now()}-${(historial.get(id)?.length ?? 0) + 1}`,
        tipo: s.tipo,
        categoria: s.tipo === "reactivate" ? null : s.categoria,
        explicacion: s.tipo === "delete" ? null : s.explicacion.trim(),
        notaInterna: s.nota?.trim() || null,
        de: antes,
        a: despues,
        avisos: u.avisos,
        creadaEn: reloj().toISOString(),
        conservar: null,
      };
      historial.set(id, [linea, ...(historial.get(id) ?? [])]);
      if (despues === null) {
        usuarios.splice(usuarios.indexOf(u), 1);
        return {
          estado: "deleted",
          avisos: u.avisos,
          servidoresPendientes: 0,
          personaAvisada: true,
        };
      }
      u.estado = despues;
      return { estado: despues, avisos: u.avisos, servidoresPendientes: 0, personaAvisada: true };
    },

    async listar() {
      await esperar();
      // Alphabetical order (with Spanish rules: "Á" goes with "A").
      return structuredClone(
        [...usuarios]
          .map((u) => ({ ...u, senalesPendientes: pendientes(u.id) }))
          .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
      );
    },

    async conservarMedida(id, motivo, nota) {
      await esperar();
      if (motivo === "other" && (nota ?? "").trim().length < 5) throw new ErrorFuente("validacion");
      for (const lista of historial.values()) {
        const m = lista.find((x) => x.id === id);
        if (!m) continue;
        m.conservar = { motivo, nota: nota?.trim() || null, desde: reloj().toISOString() };
        return;
      }
      throw new ErrorFuente("no_existe");
    },

    async soltarMedida(id) {
      await esperar();
      for (const lista of historial.values()) {
        const m = lista.find((x) => x.id === id);
        if (!m?.conservar) continue;
        m.conservar = null;
        return;
      }
      throw new ErrorFuente("no_existe");
    },

    async revisarSenal(id) {
      await esperar();
      for (const lista of senales.values()) {
        const s = lista.find((x) => x.id === id);
        if (!s) continue;
        if (s.revisadaEn) throw new ErrorFuente("estado");
        s.revisadaEn = reloj().toISOString();
        return;
      }
      throw new ErrorFuente("no_existe");
    },

    async reiniciarDosFactores(id) {
      await esperar();
      const u = usuarios.find((x) => x.id === id);
      if (!u) throw new ErrorFuente("no_existe");
      if (u.rol === "owner") throw new ErrorFuente("prohibido");
      if (!u.tiene2FA) throw new ErrorFuente("estado");
      u.tiene2FA = false;
      u.metodo2FA = null;
      return structuredClone(u);
    },

    async cambiarRol(id, cambio) {
      await esperar();
      const u = usuarios.find((x) => x.id === id);
      if (!u) throw new ErrorFuente("no_existe");
      if (u.rol === "owner") throw new ErrorFuente("prohibido");

      if (cambio.rol === "user") {
        // Removing the role: back to regular user and any permission and expiry disappear.
        u.rol = "user";
        u.permisos = [];
        u.caducaRol = null;
        return structuredClone(u);
      }

      if (cambio.permisos.length === 0) throw new ErrorFuente("validacion");
      if (!u.tiene2FA) throw new ErrorFuente("sin_2fa");
      // The expiry, if given, must be a future moment (date and time).
      const fechaValida =
        cambio.caduca === null ||
        (!Number.isNaN(Date.parse(cambio.caduca)) && Date.parse(cambio.caduca) > reloj().getTime());
      if (!fechaValida) throw new ErrorFuente("validacion");
      u.rol = "admin";
      u.permisos = expandirPermisos(cambio.permisos);
      u.caducaRol = cambio.caduca;
      return structuredClone(u);
    },
  };
}
