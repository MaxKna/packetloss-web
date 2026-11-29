/** Vergleicht SemVer-Versionen numerisch (0.10.0 > 0.9.0): ist `version` älter als `other`? */
export function isOlder(version: string, other: string): boolean {
  // wie Int("x") ?? 0 in Swift: nur ganze Zahlen zählen
  const part = (x: string) => (/^[+-]?\d+$/.test(x) ? Number(x) : 0)
  const a = version.split('.').filter((x) => x !== '').map(part)
  const b = other.split('.').filter((x) => x !== '').map(part)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0, y = b[i] ?? 0
    if (x !== y) return x < y
  }
  return false
}

/** Version der Web-App aus package.json (beim Build eingesetzt) */
export const appVersion: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'
