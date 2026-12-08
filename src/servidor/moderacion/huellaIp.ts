/**
 * Huellas de una dirección IP para detectar EVASIÓN de una penalización (doc 11 §12.4, BE-12 a5).
 *
 * La IP es un dato personal: nunca se guarda en claro para esto, sino un HMAC con clave (como el correo). De cada IP
 * salen DOS huellas: la EXACTA y la de su RED (IPv4: /24; IPv6: /64), porque una persona que cambia de móvil o de
 * router suele quedarse en la misma red. Con una IP compartida (familia, oficina, CGNAT, VPN) una coincidencia NO
 * prueba nada: por eso solo se usa como señal para que la revise una persona, jamás para bloquear.
 */
import { createHmac } from "node:crypto";
import { isIPv4, isIPv6 } from "node:net";

export interface HuellasIp {
  exacta: string;
  red: string;
}

/** IPv6 → 8 grupos de 16 bits, o `null` si no se puede leer (por ejemplo con una IPv4 incrustada rara). */
function gruposIPv6(ip: string): number[] | null {
  const sinZona = ip.split("%")[0]!.toLowerCase();
  if (sinZona.includes(".")) return null;
  const [cabeza, cola, ...resto] = sinZona.split("::");
  if (resto.length > 0) return null;
  const trozos = (t: string | undefined) => (t ? t.split(":") : []);
  const a = trozos(cabeza);
  const b = trozos(cola);
  const faltan = 8 - a.length - b.length;
  if (cola === undefined ? faltan !== 0 : faltan < 1) return null;
  const todos = [...a, ...Array<string>(cola === undefined ? 0 : faltan).fill("0"), ...b];
  const nums = todos.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return nums.length === 8 && nums.every((n) => !Number.isNaN(n)) ? nums : null;
}

/** La forma canónica de lo que se compara: `v4:a.b.c.d` / `v4net:a.b.c` o `v6:…8 grupos` / `v6net:…4 grupos`. */
export function formasDeIp(ip: string): { exacta: string; red: string } | null {
  let limpia = ip.trim();
  // `::ffff:1.2.3.4` es una IPv4 vista desde un socket IPv6: se trata como IPv4.
  const mapeada = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(limpia);
  if (mapeada) limpia = mapeada[1]!;
  if (isIPv4(limpia)) {
    const o = limpia.split(".").map(Number);
    return { exacta: `v4:${o.join(".")}`, red: `v4net:${o.slice(0, 3).join(".")}` };
  }
  if (isIPv6(limpia)) {
    const g = gruposIPv6(limpia);
    if (!g) return null;
    const hex = (xs: number[]) => xs.map((n) => n.toString(16)).join(":");
    return { exacta: `v6:${hex(g)}`, red: `v6net:${hex(g.slice(0, 4))}` };
  }
  return null; // «desconocida», vacía o basura: no hay nada que comparar
}

export function huellasDeIp(claveSello: Buffer, ip: string): HuellasIp | null {
  const f = formasDeIp(ip);
  if (!f) return null;
  const h = (x: string) =>
    createHmac("sha256", claveSello).update("jah:ip-penalizacion:v1:").update(x).digest("hex");
  return { exacta: h(f.exacta), red: h(f.red) };
}
