// IPv4-Subnetz-Rechnung für den Schritt „subnet“. Adressen als vorzeichenlose 32-Bit-Zahl.

/** Liest eine IPv4-Adresse (a.b.c.d); undefined, wenn sie ungültig ist */
export function parseIPv4(s: string): number | undefined {
  const parts = s.split('.')
  if (parts.length !== 4 || !parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255)) return undefined
  return parts.reduce((a, p) => a * 256 + Number(p), 0)
}

export function formatIPv4(n: number): string {
  const u = n >>> 0
  return [u >>> 24, (u >>> 16) & 255, (u >>> 8) & 255, u & 255].join('.')
}

/** Subnetzmaske zum Präfix (0…32) */
export const maskOf = (prefix: number): number => (prefix <= 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0)

export interface SubnetInfo {
  prefix: number
  /** z. B. 192.168.10.0/26 */
  cidr: string
  mask: string
  network: string
  broadcast: string
  first: string
  last: string
  /** nutzbare Geräteadressen: 2^(32−p) − 2 */
  usable: number
  /** 32 Bits der Netzadresse, je '0' oder '1' */
  bits: string
}

/** Netz, Broadcast und Bereich für `address`/`prefix`. Gedacht für Präfixe 8…30 (keine Sonderfälle /31, /32). */
export function subnet(address: number, prefix: number): SubnetInfo {
  const m = maskOf(prefix)
  const net = (address & m) >>> 0
  const bc = (net | (~m >>> 0)) >>> 0
  return {
    prefix,
    cidr: `${formatIPv4(net)}/${prefix}`,
    mask: formatIPv4(m),
    network: formatIPv4(net),
    broadcast: formatIPv4(bc),
    first: formatIPv4(net + 1),
    last: formatIPv4(bc - 1),
    usable: 2 ** (32 - prefix) - 2,
    bits: net.toString(2).padStart(32, '0'),
  }
}
