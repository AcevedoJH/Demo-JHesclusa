/**
 * Del error de la fuente de datos al texto que ve la persona. Las pantallas tratan primero los códigos
 * que les atañen (versión, contraseña, límite…); lo que queda cae aquí, para no decir «no se ha podido»
 * cuando en realidad no hay conexión, ha caducado la sesión o el servidor está saturado.
 */
import { ErrorFuente } from "@/datos/errores";
import type { ClaveTexto } from "./es";

export function claveDeError(err: unknown, porDefecto: ClaveTexto = "errGeneric"): ClaveTexto {
  if (!(err instanceof ErrorFuente)) return porDefecto;
  switch (err.codigo) {
    case "no_autenticado":
      return "errGenSession";
    case "prohibido":
      return "errGenForbidden";
    case "servidor_desactivado":
    case "url_no_permitida":
      return "errGenServerBlocked";
    case "pausa_general":
      return "errGenPaused";
    case "sin_2fa":
      return "errGen2fa";
    case "no_existe":
      return "errGenNotFound";
    case "version":
    case "estado":
      return "errGenConflict";
    case "demasiadas_peticiones":
      return "errGenTooMany";
    case "red":
      return "errGenNetwork";
    case "acceso_caducado":
      return "errGenAccess";
    case "servidor":
    case "respuesta_invalida":
      return "errGenServer";
    default:
      return porDefecto;
  }
}
