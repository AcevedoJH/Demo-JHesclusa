/**
 * Classification of IP addresses (anti-SSRF).
 *
 * Policy: an address is only "public" if it lies in a known global-unicast
 * range. Everything else (private, loopback, link-local, CGNAT,
 * documentation, multicast, reserved…) is rejected. It is parsed by hand so as
 * not to depend on `net.BlockList` nor on the textual form of the address.
 */
import { isIP } from "node:net";

/** [base, bits] of the NON-public IPv4 ranges. */
const IPV4_BLOQUEADOS: ReadonlyArray<readonly [number, number]> = [
  [0x00000000, 8], // 0.0.0.0/8 "this network"
  [0x0a000000, 8], // 10/8 private
  [0x64400000, 10], // 100.64/10 CGNAT
  [0x7f000000, 8], // 127/8 loopback
  [0xa9fe0000, 16], // 169.254/16 link-local (cloud metadata)
  [0xac100000, 12], // 172.16/12 private
  [0xc0000000, 24], // 192.0.0/24 IETF protocol
  [0xc0000200, 24], // 192.0.2/24 documentation
  [0xc0586300, 24], // 192.88.99/24 6to4 relay
  [0xc0a80000, 16], // 192.168/16 private
  [0xc6120000, 15], // 198.18/15 benchmarking
  [0xc6336400, 24], // 198.51.100/24 documentation
  [0xcb007100, 24], // 203.0.113/24 documentation
  [0xe0000000, 4], // 224/4 multicast
  [0xf0000000, 4], // 240/4 reserved (includes broadcast)
];

/** The same non-public IPv4 ranges in CIDR notation (used by the deployment firewall and its consistency test). */
export function rangosIpv4NoPublicos(): string[] {
  return IPV4_BLOQUEADOS.map(([base, bits]) => {
    const o = [base >>> 24, (base >>> 16) & 255, (base >>> 8) & 255, base & 255];
    return `${o.join(".")}/${bits}`;
  });
}

function ipv4ANumero(texto: string): number | null {
  const partes = texto.split(".");
  if (partes.length !== 4) return null;
  let n = 0;
  for (const p of partes) {
    if (!/^(0|[1-9]\d{0,2})$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

function ipv4Publica(n: number): boolean {
  for (const [base, bits] of IPV4_BLOQUEADOS) {
    const tam = 2 ** (32 - bits);
    if (n >= base && n < base + tam) return false;
  }
  return true;
}

/** Expands an IPv6 address into 8 groups of 16 bits; null if it is not valid. */
function ipv6AGrupos(texto: string): number[] | null {
  if (texto.includes("%")) return null; // zone id: never
  let t = texto.toLowerCase();
  // Embedded IPv4 tail (::ffff:1.2.3.4)
  const m = /^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(t);
  if (m) {
    const v4 = ipv4ANumero(m[2]);
    if (v4 === null) return null;
    t = `${m[1]}${((v4 >>> 16) & 0xffff).toString(16)}:${(v4 & 0xffff).toString(16)}`;
  }
  const dobles = t.split("::");
  if (dobles.length > 2) return null;
  const aGrupos = (s: string): number[] | null => {
    if (s === "") return [];
    const out: number[] = [];
    for (const g of s.split(":")) {
      if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
      out.push(parseInt(g, 16));
    }
    return out;
  };
  const izq = aGrupos(dobles[0]);
  if (izq === null) return null;
  if (dobles.length === 1) return izq.length === 8 ? izq : null;
  const der = aGrupos(dobles[1]);
  if (der === null) return null;
  const falta = 8 - izq.length - der.length;
  if (falta < 1) return null;
  return [...izq, ...new Array<number>(falta).fill(0), ...der];
}

function prefijoIgual(g: number[], base: number[], bits: number): boolean {
  for (let i = 0; i < 8 && bits > 0; i++) {
    const b = Math.min(16, bits);
    const mascara = (0xffff << (16 - b)) & 0xffff;
    if ((g[i] & mascara) !== (base[i] & mascara)) return false;
    bits -= b;
  }
  return true;
}

function ipv6Publica(g: number[]): boolean {
  // Mapped IPv4 (::ffff:a.b.c.d): judged by its IPv4.
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
    return ipv4Publica(((g[6] << 16) | g[7]) >>> 0);
  }
  // Global unicast only, 2000::/3...
  if (!prefijoIgual(g, [0x2000, 0, 0, 0, 0, 0, 0, 0], 3)) return false;
  // ...minus the special ranges inside it.
  const excluidos: ReadonlyArray<readonly [number[], number]> = [
    [[0x2001, 0, 0, 0, 0, 0, 0, 0], 23], // 2001::/23 IETF protocol (Teredo, etc.)
    [[0x2001, 0x0db8, 0, 0, 0, 0, 0, 0], 32], // documentation
    [[0x2002, 0, 0, 0, 0, 0, 0, 0], 16], // 6to4
    [[0x3ffe, 0, 0, 0, 0, 0, 0, 0], 16], // 6bone (obsolete)
  ];
  return !excluidos.some(([base, bits]) => prefijoIgual(g, base, bits));
}

/** true only if `ip` is a valid IPv4/IPv6 address on the public internet. */
export function esDireccionPublica(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const n = ipv4ANumero(ip);
    return n !== null && ipv4Publica(n);
  }
  if (version === 6 || ip.includes(":")) {
    const g = ipv6AGrupos(ip);
    return g !== null && ipv6Publica(g);
  }
  return false;
}

/**
 * true if the text is an IP literal (any form), including the odd ones
 * (decimal, hex, octal) that some resolvers accept.
 */
export function pareceIp(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "");
  if (isIP(h) !== 0) return true;
  if (h.includes(":")) return true;
  // All numeric/hex with dots: 2130706433, 0x7f.1, 0177.0.0.1…
  return /^(0x[0-9a-f]*|\d+)(\.(0x[0-9a-f]*|\d+))*$/i.test(h);
}
