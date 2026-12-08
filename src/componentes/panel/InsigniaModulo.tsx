/** Insignia con el módulo que generó una propuesta (Instagram, webhook o correo). */
import type { ModuloCola } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";

export function InsigniaModulo({ modulo }: { modulo: ModuloCola }) {
  const t = useTexto();
  return (
    <span className={`pill module ${modulo}`} data-modulo={modulo}>
      {t(modulo === "instagram" ? "mqInstagram" : modulo === "webhook" ? "mqWebhook" : "mqEmail")}
    </span>
  );
}
