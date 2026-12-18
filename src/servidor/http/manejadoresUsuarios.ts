/**
 * Usuarios de la plataforma, vistos por el TITULAR (BE-16 b2; el resto de BE-13 —roles, delegados— llegará después).
 * Sirve para que la sección «Medidas» (doc 11 §12) encuentre a la persona: listado con buscador y ficha con su
 * historial de medidas.
 *
 * PRIVACIDAD (doc 11, texto de la maqueta «usrPrivacy»): el titular ve QUIÉN es la persona, su rol, su estado de
 * cuenta y cuándo se conectó por última vez. NO ve lo que hace en la plataforma ni sus servidores, y nunca sale
 * ninguna credencial, hash de contraseña ni dato de sesión.
 */
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { permisosVigentes, resumenesVigentes, type ResumenPermisos } from "../admin/permisos";
import { anotar } from "../auditoria";
import {
  auditoria,
  declaracionesCuenta,
  invitaciones,
  medidasCuenta,
  senalesEvasion,
  user,
} from "../bd/esquema";
import { autorizar } from "./manejadoresCola";
import { exigirPermiso } from "./permisosAdmin";
import { ErrorHttp, noEncontrado, validacion } from "./errores";
import {
  exigirMutacion,
  ipDe,
  json,
  sinContenido,
  type Parametros,
  type Servidor,
} from "./contexto";

/** Solo el titular (y con 2FA, lo exige `autorizar`): un delegado NO puede (datos de evasión, por ejemplo). */
async function exigirTitular(req: Request, srv: Servidor) {
  const a = await autorizar(req, srv);
  if (a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  return a;
}

/** Titular o delegado con `users_view` (ver la lista y la ficha) o `users_manage` (que incluye lo anterior). */
const exigirVerUsuarios = (req: Request, srv: Servidor) =>
  exigirPermiso(req, srv, "users_view", "users_manage");
/** Titular o delegado con `users_manage`: ver el registro de actividad y, en otras rutas, suspender y reiniciar el 2FA. */
const exigirGestionarUsuarios = (req: Request, srv: Servidor) =>
  exigirPermiso(req, srv, "users_manage");

/**
 * ¿Es la cuenta de otro administrador (o la del titular)? Un delegado NUNCA actúa sobre ellas, ni siquiera con
 * `users_manage`: solo el titular puede tocar a los administradores. Se mira el rol guardado Y las concesiones
 * vigentes (un delegado con permisos vigentes lo es aunque su fila diga `user`).
 */
export async function esCuentaDeAdministracion(
  bd: Parameters<typeof permisosVigentes>[0],
  persona: { id: string; rol: string },
): Promise<boolean> {
  if (persona.rol !== "user") return true;
  return (await permisosVigentes(bd, persona.id)).length > 0;
}

const Consulta = z.object({
  q: z.string().trim().max(100).default(""),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(500).optional(),
});

/** Quita tildes y pasa a minúsculas, para que «maria» encuentre «María» (la base de datos hace lo mismo abajo). */
export const sinTildes = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** La misma normalización, pero hecha por PostgreSQL sobre la columna (sin la extensión `unaccent`). */
const normalizada = (columna: unknown) =>
  sql`translate(lower(${columna}), 'áàäâéèëêíìïîóòöôúùüûñ', 'aaaaeeeeiiiioooouuuun')`;

const Cursor = z.object({ n: z.string(), i: z.string().min(1) });
function leerCursor(valor: string): { nombre: string; id: string } {
  try {
    const o = Cursor.parse(JSON.parse(Buffer.from(valor, "base64url").toString("utf8")));
    return { nombre: o.n, id: o.i };
  } catch {
    throw validacion([{ field: "cursor", code: "invalid" }]);
  }
}
const escribirCursor = (nombre: string, id: string) =>
  Buffer.from(JSON.stringify({ n: nombre, i: id })).toString("base64url");

/** Última vez que la persona estuvo conectada: la sesión más reciente (puede no existir: nunca entró o las cerraron). */
// OJO: nombres escritos a mano y calificados. Drizzle, en un `select` de una sola tabla, escribe las columnas SIN
// tabla («"id"»), y dentro del subselect eso apuntaría a `session.id` en lugar de `user.id`.
const ultimaConexion = sql<
  Date | string | null
>`(select max(s."updated_at") from "session" s where s."user_id" = "user"."id")`;

/**
 * ¿Tiene la persona una aplicación autenticadora YA confirmada? (el factor fuerte). Con el 2FA activado: sí = aplicación,
 * no = código por correo (misma regla que `metodoDosFactores`; aquí en SQL para no hacer una consulta por fila).
 */
const aplicacionConfirmada = sql<boolean>`exists (select 1 from "two_factor" tf where tf."user_id" = "user"."id" and tf."verified" is not false)`;

export const resumen = (
  u: {
    id: string;
    name: string;
    email: string;
    rol: string;
    estado: string;
    avisosN: number;
    createdAt: Date;
    twoFactorEnabled: boolean | null;
    appConfirmada?: boolean | null;
    ultima: Date | string | null;
    senales: number | string;
    avisoInactividadEn?: Date | null;
    nombreCompleto?: string | null;
  },
  admin?: ResumenPermisos,
) => ({
  id: u.id,
  name: u.name,
  // Nombre real: solo lo ve el titular (listado de administración) y solo sirve para moderar (doc 10).
  full_name: u.nombreCompleto ?? null,
  email: u.email,
  // `admin` = delegado con algún permiso VIGENTE (BE-13); si caducó o se revocó, vuelve a verse como `user`.
  role: admin && admin.permisos.length > 0 ? "admin" : u.rol,
  status: u.estado,
  warnings: u.avisosN,
  two_factor_enabled: u.twoFactorEnabled === true,
  // Método del segundo factor (solo para que el titular lo distinga): `totp` = aplicación, `email` = código por correo.
  two_factor_method: u.twoFactorEnabled === true ? (u.appConfirmada ? "totp" : "email") : null,
  joined_at: u.createdAt.toISOString(),
  last_seen_at: u.ultima ? new Date(u.ultima).toISOString() : null,
  // Señales de posible evasión SIN revisar (BE-12 a5): solo un aviso para el titular, nunca una medida.
  pending_evasion_signals: Number(u.senales),
  // Permisos de administración delegada VIGENTES (BE-13): vacío si no es delegada o si caducaron/se revocaron.
  permissions: admin?.permisos ?? [],
  // Momento exacto (ISO, con hora) en que caducan; `null` = no caducan o no es delegada.
  role_expires_at: admin?.caducaEn ? admin.caducaEn.toISOString() : null,
});

/**
 * Lo que NO ve un delegado de una persona: su nombre real (solo sirve para moderar y lo decide el titular) y el
 * aviso de señales de evasión. El titular lo ve todo.
 */
export function paraQuien<T extends { full_name: string | null; pending_evasion_signals: number }>(
  rol: string,
  r: T,
): T {
  return rol === "owner" ? r : { ...r, full_name: null, pending_evasion_signals: 0 };
}

export const columnas = {
  id: user.id,
  name: user.name,
  email: user.email,
  rol: user.rol,
  estado: user.estado,
  avisosN: user.avisosN,
  createdAt: user.createdAt,
  twoFactorEnabled: user.twoFactorEnabled,
  appConfirmada: aplicacionConfirmada,
  ultima: ultimaConexion,
  avisoInactividadEn: user.avisoInactividadEn,
  nombreCompleto: user.nombreCompleto,
  senales: sql<number>`(select count(*) from "senales_evasion" se where se."cuenta" = "user"."id" and se."revisada_en" is null)`,
};

/**
 * `GET /admin/users?q=&limit=&cursor=`: personas con cuenta, por orden alfabético, con buscador por nombre o correo
 * (sin distinguir mayúsculas ni tildes). Paginación por cursor: estable aunque entren o salgan cuentas mientras se pagina.
 */
export async function usuariosListar(req: Request, srv: Servidor): Promise<Response> {
  const a = await exigirVerUsuarios(req, srv);
  const q = Consulta.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success)
    throw validacion(q.error.issues.map((i) => ({ field: i.path.join("."), code: i.code })));
  const { limit } = q.data;
  const cursor = q.data.cursor ? leerCursor(q.data.cursor) : null;
  const buscado = sinTildes(q.data.q);
  const orden = sql`lower(${user.name})`;

  const filas = await srv.bd
    .select({ ...columnas, clave: sql<string>`lower(${user.name})` })
    .from(user)
    .where(
      and(
        // `strpos` busca un trozo de texto LITERAL: los comodines (%, _) de una búsqueda no significan nada especial.
        buscado
          ? sql`(strpos(${normalizada(user.name)}, ${buscado}) > 0 or strpos(${normalizada(user.email)}, ${buscado}) > 0)`
          : undefined,
        // Comparación de «fila» (nombre, id) para continuar justo donde acabó la página anterior.
        cursor ? sql`(${orden}, ${user.id}) > (${cursor.nombre}, ${cursor.id})` : undefined,
      ),
    )
    .orderBy(asc(orden), asc(user.id))
    .limit(limit + 1);

  const pagina = filas.slice(0, limit);
  const ultima = pagina.at(-1);
  const permisos = await resumenesVigentes(
    srv.bd,
    pagina.map((u) => u.id),
  );
  return json({
    items: pagina.map((u) => paraQuien(a.rol, resumen(u, permisos.get(u.id)))),
    next_cursor: filas.length > limit && ultima ? escribirCursor(ultima.clave, ultima.id) : null,
  });
}

/** `GET /admin/users/:id`: la ficha de una persona con su historial de medidas (lo más reciente primero). */
export async function usuarioObtener(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await exigirVerUsuarios(req, srv);
  const esTitular = a.rol === "owner";
  const id = p.id ?? "";
  if (id.length < 1 || id.length > 200) throw noEncontrado();
  const [u] = await srv.bd.select(columnas).from(user).where(eq(user.id, id));
  if (!u) throw noEncontrado();
  const historial = await srv.bd
    .select()
    .from(medidasCuenta)
    .where(eq(medidasCuenta.cuenta, id))
    .orderBy(desc(medidasCuenta.creadaEn), desc(medidasCuenta.id))
    .limit(100);
  const declaraciones = await srv.bd
    .select()
    .from(declaracionesCuenta)
    .where(eq(declaracionesCuenta.cuenta, id))
    .orderBy(desc(declaracionesCuenta.creadaEn))
    .limit(50);
  // Las señales de evasión (coincidencias de IP) son SOLO del titular: un delegado no las ve ni sabe que existen.
  const senales = !esTitular
    ? []
    : await srv.bd
        .select({
          s: senalesEvasion,
          tipo: medidasCuenta.tipo,
          origen: medidasCuenta.cuenta,
          medidaEn: medidasCuenta.creadaEn,
        })
        .from(senalesEvasion)
        .innerJoin(medidasCuenta, eq(medidasCuenta.id, senalesEvasion.medida))
        .where(eq(senalesEvasion.cuenta, id))
        .orderBy(desc(senalesEvasion.creadaEn));
  // Contexto para decidir si una señal es real o un falso positivo (BE-12 a6). SOLO datos que ya existen: nada
  // nuevo se guarda ni se muestra la IP. `invited_by_me`: true = la invitaste tú; false = otra persona; null = no
  // hay invitación (cuenta creada por otra vía).
  let invitadaPorMi: boolean | null = null;
  if (senales.length > 0) {
    const [inv] = await srv.bd
      .select({ creadaPor: invitaciones.creadaPor })
      .from(invitaciones)
      .where(eq(invitaciones.usadaPor, id))
      .limit(1);
    invitadaPorMi = inv ? inv.creadaPor === a.idUsuario : null;
  }
  const permisos = await resumenesVigentes(srv.bd, [u.id]);
  return json({
    ...paraQuien(a.rol, resumen(u, permisos.get(u.id))),
    // ¿Puede ESTA persona (titular o delegado) suspender, reactivar o reiniciar el 2FA de esta cuenta? Un delegado
    // no puede con otros administradores ni con el titular. Solo para que la pantalla no ofrezca lo que el servidor
    // rechazaría (la comprobación real se repite en cada acción).
    manageable: esTitular || !(await esCuentaDeAdministracion(srv.bd, { id: u.id, rol: u.rol })),
    // Aviso de inactividad (12 meses) entregado: fecha en que se envió, o null si no hay.
    inactivity_notice_at: u.avisoInactividadEn ? u.avisoInactividadEn.toISOString() : null,
    // Coincidencias de IP con cuentas penalizadas: pista para REVISAR, no prueba (IP compartidas, VPN…).
    evasion_context:
      senales.length > 0
        ? {
            // Cuántas cuentas penalizadas DISTINTAS coinciden: varias suele indicar una red compartida (oficina,
            // datos móviles, VPN), no una persona concreta.
            distinct_sources: new Set(senales.map((x) => x.origen)).size,
            invited_by_me: invitadaPorMi,
          }
        : null,
    evasion_signals: senales.map(({ s, tipo, origen, medidaEn }) => ({
      id: s.id,
      level: s.nivel,
      reason: s.motivo,
      measure_id: s.medida,
      measure_type: tipo,
      source_account_id: origen,
      // Horas entre la medida de la cuenta penalizada y el alta de ESTA cuenta (negativo = ya existía antes).
      hours_after_measure: Math.round((u.createdAt.getTime() - medidaEn.getTime()) / 3_600_000),
      created_at: s.creadaEn.toISOString(),
      reviewed_at: s.revisadaEn ? s.revisadaEn.toISOString() : null,
    })),
    // Lo que la persona escribió desde su cuenta suspendida o bloqueada (para la revisión humana).
    statements: declaraciones.map((d) => ({
      id: d.id,
      measure_id: d.medida,
      text: d.texto,
      created_at: d.creadaEn.toISOString(),
    })),
    // La interfaz no muestra botones de medida sobre uno mismo (y el servidor tampoco las acepta, b4).
    is_self: u.id === a.idUsuario,
    measures: historial.map((m) => ({
      id: m.id,
      type: m.tipo,
      category: m.categoria,
      explanation: m.explicacion,
      internal_note: m.notaInterna,
      from_status: m.estadoAnterior,
      to_status: m.estadoNuevo,
      warnings: m.avisosN,
      created_at: m.creadaEn.toISOString(),
      // Evidencia que no se purga a los 12 meses (null si no está marcada).
      retention: m.conservarMotivo
        ? {
            reason: m.conservarMotivo,
            note: m.conservarNota,
            since: m.conservarEn?.toISOString() ?? null,
          }
        : null,
    })),
  });
}

/** `POST /admin/evasion-signals/:id/review`: el titular marca la señal como revisada (no cambia nada más). */
export async function senalRevisar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  exigirMutacion(req, srv);
  const a = await exigirTitular(req, srv);
  const id = p.id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw noEncontrado();
  const [f] = await srv.bd
    .update(senalesEvasion)
    .set({ revisadaPor: a.idUsuario, revisadaEn: new Date() })
    .where(and(eq(senalesEvasion.id, id), sql`${senalesEvasion.revisadaEn} is null`))
    .returning({ cuenta: senalesEvasion.cuenta });
  if (!f) {
    // ¿No existe, o ya estaba revisada? Lo segundo es un 409 para no confundir al titular.
    const [existe] = await srv.bd
      .select({ id: senalesEvasion.id })
      .from(senalesEvasion)
      .where(eq(senalesEvasion.id, id));
    if (!existe) throw noEncontrado();
    throw new ErrorHttp(409, "already_reviewed");
  }
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: f.cuenta,
    accion: "senal_evasion.revisar",
    referencia: id,
    ip: ipDe(req),
  });
  return sinContenido();
}

/**
 * `GET /admin/users/:id/activity` — registro de actividad de UNA cuenta, para el titular (decisión 2026-12-12) y para un
 * delegado con `users_manage` (18/12/2026; sin IP y solo de cuentas normales):
 * sirve para resolver dudas o peticiones de la persona y para investigar (intentos fallidos, cambios, etc.). La
 * persona NO ve este registro (ni siquiera en «Descargar mis datos»). Cada consulta queda anotada
 * (`titular.ver_registro`). Sin contenidos ni secretos: es la auditoría (acción, fecha, IP, referencia).
 */
export async function usuarioRegistro(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await exigirGestionarUsuarios(req, srv);
  const esTitular = a.rol === "owner";
  const id = p.id ?? "";
  if (id.length < 1 || id.length > 200) throw noEncontrado();
  const [u] = await srv.bd.select({ id: user.id, rol: user.rol }).from(user).where(eq(user.id, id));
  if (!u) throw noEncontrado();
  // Un delegado no ve el registro de otros administradores ni del titular.
  if (!esTitular && (await esCuentaDeAdministracion(srv.bd, u)))
    throw new ErrorHttp(403, "forbidden");
  const filas = await srv.bd
    .select()
    .from(auditoria)
    .where(eq(auditoria.propietario, id))
    .orderBy(desc(auditoria.cuando))
    .limit(200);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: id,
    accion: esTitular ? "titular.ver_registro" : "delegado.ver_registro",
    ip: ipDe(req),
  });
  return json({
    entries: filas.map((f) => ({
      id: f.id,
      at: f.cuando.toISOString(),
      action: f.accion,
      // Quién lo hizo, sin exponer ids ajenos: la propia persona, tú (el titular), el sistema u otra persona/desconocida.
      actor:
        f.actor === id
          ? "self"
          : f.actor === a.idUsuario
            ? "owner"
            : f.actor === "sistema"
              ? "system"
              : f.actor === "desconocido"
                ? "unknown"
                : "other",
      // La IP es un dato sensible: solo la ve el titular.
      ip: esTitular ? f.ip : null,
      server: f.servidor,
      reference: f.referencia,
      details: f.detalles,
    })),
  });
}
