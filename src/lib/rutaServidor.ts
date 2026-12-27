/**
 * Address of a server's page.
 *
 * In the static export of the public demo (`npm run build:estatica`) there is no server to answer for new addresses:
 * only the sample servers have a page built in advance. A server that the visitor adds is opened through `/servers/view`,
 * a page that the export script creates and that reads the id from the query.
 */
export const IDS_DE_EJEMPLO = ["s-instagram", "s-ejemplo", "s-multiuso", "s-notas"];

export function rutaServidor(id: string, modulo?: string): string {
  const sinPagina = process.env.NEXT_PUBLIC_DEMO_ESTATICA === "1" && !IDS_DE_EJEMPLO.includes(id);
  const consulta = new URLSearchParams();
  if (sinPagina) consulta.set("id", id);
  if (modulo) consulta.set("modulo", modulo);
  const base = sinPagina ? "/servers/view" : `/servers/${id}`;
  return consulta.size > 0 ? `${base}?${consulta}` : base;
}
