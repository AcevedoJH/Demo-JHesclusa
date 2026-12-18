/**
 * Fingerprints of an IP address to detect EVASION of a penalty.
 *
 * The IP is personal data: it is never stored in the clear for this, only a keyed HMAC (like the email). Two fingerprints
 * come out of each IP: the EXACT one and that of its NETWORK (IPv4: /24; IPv6: /64), because a person who changes phone or
 * router usually stays on the same network. With a shared IP (family, office, CGNAT, VPN) a match proves NOTHING:
 * that is why it is only used as a signal for a person to review, never to block.
 */
import { createHmac } from "node:crypto";
import { isIPv4, isIPv6 } from "node:net";

export interface HuellasIp {
  exacta: string;
  red: string;
}

/** IPv6 → 8 groups of 16 bits, or `null` if it cannot be read (for example with an odd embedded IPv4). */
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

/** The canonical form of what is compared: `v4:a.b.c.d` / `v4net:a.b.c` or `v6:…8 groups` / `v6net:…4 groups`. */
export function formasDeIp(ip: string): { exacta: string; red: string } | null {
  let limpia = ip.trim();
  // `::ffff:1.2.3.4` is an IPv4 seen from an IPv6 socket: it is treated as IPv4.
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
  return null; // "unknown", empty or garbage: there is nothing to compare
}

export function huellasDeIp(claveSello: Buffer, ip: string): HuellasIp | null {
  const f = formasDeIp(ip);
  if (!f) return null;
  const h = (x: string) =>
    createHmac("sha256", claveSello).update("jah:ip-penalizacion:v1:").update(x).digest("hex");
  return { exacta: h(f.exacta), red: h(f.red) };
}
