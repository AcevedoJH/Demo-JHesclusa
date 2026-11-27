/**
 * Datos públicos del titular del servicio (para las páginas legales).
 * Es el ÚNICO sitio del código con datos del titular: al reutilizar el proyecto
 * como plantilla, solo se cambia este archivo (doc 09).
 * No incluye el NIF ni el domicilio completo (decisión del doc 10, nota 1).
 */
export const TITULAR = {
  nombre: "Javier Acevedo Herrera",
  municipio: "Ciudad Ejemplo",
  correoContacto: "contacto@acevedojavier.dev",
} as const;
