/**
 * Datos públicos del titular del servicio (para las páginas legales).
 * Es el ÚNICO sitio del código con datos del titular: al reutilizar el proyecto
 * como plantilla, solo se cambia este archivo (doc 09).
 * Domicilio con número de calle, sin piso ni puerta (decisión del titular, 2026-12-04; doc 09).
 * El NIF se publica por decisión del titular (2026-12-04; art. 10.1.e LSSI-CE).
 */
export const TITULAR = {
  nombre: "Javier Acevedo Herrera",
  nif: "12345678Z",
  municipio: "Ciudad Ejemplo",
  direccion: "Calle Ejemplo, 1, 00000 Ciudad Ejemplo, España",
  correoContacto: "contacto@acevedojavier.dev",
} as const;
