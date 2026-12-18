/**
 * Public data of the service's owner (for the legal pages).
 * It is the ONLY place in the code with the owner's data: when reusing the project
 * as a template, only this file is changed.
 * Address with street number, without floor or door (the owner's decision).
 * The tax ID is published by the owner's decision (art. 10.1.e LSSI-CE).
 */
export const TITULAR = {
  nombre: "Javier Acevedo Herrera",
  nif: "12345678Z",
  municipio: "Ciudad Ejemplo",
  direccion: "Calle Ejemplo, 1, 00000 Ciudad Ejemplo, España",
  correoContacto: "contacto@acevedojavier.dev",
} as const;
