/**
 * Usuarios de EJEMPLO (mock) para la pantalla «Usuarios» del titular. Son 41 cuentas ficticias
 * (40 + el titular) para poder probar el buscador y la paginación. Reproduce las reglas de la
 * gestión de administradores del doc 20 §3.10:
 *  - el titular no se puede modificar,
 *  - un administrador necesita al menos un permiso y la verificación en dos pasos,
 *  - la fecha de caducidad del rol, si se pone, tiene que ser futura.
 */
import { ErrorFuente } from "../errores";
import type { FuenteUsuarios } from "../fuente";
import type { PermisoAdmin, UsuarioListado } from "../tipos";
import { fechaEnZona, sumarDias } from "@/lib/fechas";
import { LATENCIA_MS } from "./datosDemo";

export interface OpcionesUsuariosMock {
  latenciaMs?: number;
  /** Reloj inyectable para que las pruebas tengan fechas fijas. */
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

/** Correo de ejemplo a partir del nombre: sin tildes y en minúsculas. */
function correoDe(nombre: string, apellido: string): string {
  const limpio = `${nombre}.${apellido}`.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return `${limpio.toLowerCase()}@ejemplo.com`;
}

export function crearFuenteUsuariosMock(opciones: OpcionesUsuariosMock = {}): FuenteUsuarios {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  const ahora = reloj();

  // Datos repetibles (no aleatorios): la «última conexión» va de hoy a hace más de un año.
  const usuarios: UsuarioListado[] = NOMBRES.flatMap((nombre, i) =>
    APELLIDOS.map((apellido, j) => {
      const n = i * 2 + j;
      return {
        id: `u-${n + 1}`,
        nombre: `${nombre} ${apellido}`,
        correo: correoDe(nombre, apellido),
        rol: "user" as const,
        permisos: [] as PermisoAdmin[],
        caducaRol: null,
        estado: n % 13 === 5 ? ("suspended" as const) : ("active" as const),
        ultimaConexion: new Date(ahora.getTime() - ((n * 9) % 400) * 86_400_000).toISOString(),
        alta: sumarDias(ahora, -(60 + n * 7)),
        tiene2FA: n % 3 !== 0,
      };
    }),
  );
  // Dos administradores delegados de ejemplo (uno con caducidad) y el titular.
  Object.assign(usuarios[3], {
    rol: "admin",
    permisos: ["moderation"],
    caducaRol: sumarDias(ahora, 60),
    tiene2FA: true, // quien es administrador ya tiene la verificación en dos pasos
  });
  Object.assign(usuarios[8], { rol: "admin", permisos: ["invitations"], tiene2FA: true });
  usuarios.push({
    id: "u-titular",
    nombre: "Titular",
    correo: "titular@ejemplo.com",
    rol: "owner",
    permisos: ["invitations", "moderation"],
    caducaRol: null,
    estado: "active",
    ultimaConexion: ahora.toISOString(),
    alta: "2026-01-10",
    tiene2FA: true,
  });

  return {
    async listar() {
      await esperar();
      // Orden alfabético (con las reglas del español: la «Á» va con la «A»).
      return structuredClone([...usuarios].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
    },

    async cambiarRol(id, cambio) {
      await esperar();
      const u = usuarios.find((x) => x.id === id);
      if (!u) throw new ErrorFuente("no_existe");
      if (u.rol === "owner") throw new ErrorFuente("prohibido");

      if (cambio.rol === "user") {
        // Quitar el rol: vuelve a usuario normal y desaparece cualquier permiso y caducidad.
        u.rol = "user";
        u.permisos = [];
        u.caducaRol = null;
        return structuredClone(u);
      }

      if (cambio.permisos.length === 0) throw new ErrorFuente("validacion");
      if (!u.tiene2FA) throw new ErrorFuente("sin_2fa");
      // La caducidad, si se indica, debe ser una fecha futura (mañana o después).
      const fechaValida =
        cambio.caduca === null ||
        (/^\d{4}-\d{2}-\d{2}$/.test(cambio.caduca) && cambio.caduca > fechaEnZona(reloj()));
      if (!fechaValida) throw new ErrorFuente("validacion");
      u.rol = "admin";
      u.permisos = [...new Set(cambio.permisos)];
      u.caducaRol = cambio.caduca;
      return structuredClone(u);
    },
  };
}
