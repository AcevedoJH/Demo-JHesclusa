/**
 * Tabla de rutas de la API (relativas a `/api/v1`). Una sola fuente: los archivos de `src/app/api/`
 * y las pruebas usan esta misma tabla, así no puede haber una ruta sin probar ni al revés.
 */
import * as m from "./manejadores";
import type { Manejador } from "./enrutador";

export const RUTAS = {
  "GET /csrf": m.csrf,
  "POST /auth/login": m.login,
  "POST /auth/login/2fa": m.loginDosFactores,
  "POST /auth/logout": m.logout,
  "GET /me": m.yo,
  "POST /auth/2fa/start": m.dosFactoresIniciar,
  "POST /auth/2fa/confirm": m.dosFactoresConfirmar,
  "POST /auth/2fa/disable": m.dosFactoresDesactivar,
  "POST /auth/password/change": m.cambiarClave,
  "POST /auth/logout-others": m.cerrarOtrasSesiones,
  "GET /me/settings": m.ajustesObtener,
  "PUT /me/settings": m.ajustesGuardar,
} as const satisfies Record<string, Manejador>;

export type ClaveRuta = keyof typeof RUTAS;
