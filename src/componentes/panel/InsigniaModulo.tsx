/** Badge with the module that generated a proposal (Instagram, webhook or email). */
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
