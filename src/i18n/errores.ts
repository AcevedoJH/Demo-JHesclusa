/**
 * From the data source's error to the text the person sees. Screens handle first the codes
 * that concern them (version, password, limit…); what is left falls here, so as not to say "could not be done"
 * when in fact there is no connection, the session expired or the server is overloaded.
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
