// Prüfung und Lösungslogik der Erkunden-Schritte ab App 0.5.0: sort, match, subnet, trace.
// Die strenge Prüfung macht tools/validate-content.js im App-Repo; hier nur, was die Darstellung braucht.
// Ein Schritt, der das nicht erfüllt, wird übersprungen wie ein unbekannter Typ.

import type { LessonStep } from './content'
import { parseIPv4 } from './subnet'

export const SUBNET_MIN = 8, SUBNET_MAX = 30

const unique = (xs: string[]) => new Set(xs).size === xs.length

/** Reglergrenzen eines subnet-Schritts (Standard 8…30, nie außerhalb) */
export function subnetRange(p: LessonStep): { min: number; max: number } {
  const min = Math.max(SUBNET_MIN, Math.min(SUBNET_MAX, p.min ?? SUBNET_MIN))
  const max = Math.max(min, Math.min(SUBNET_MAX, p.max ?? SUBNET_MAX))
  return { min, max }
}

/** Kann die App den Schritt darstellen? */
export function playable(p: LessonStep): boolean {
  switch (p.type) {
    case 'sort': {
      const it = p.sortItems ?? []
      return it.length >= 2 && unique(it.map((x) => x.id))
    }
    case 'match': {
      const ps = p.pairs ?? []
      return ps.length >= 2 && unique(ps.map((x) => x.id)) && unique(ps.map((x) => x.right))
    }
    case 'subnet': {
      if (p.address === undefined || parseIPv4(p.address) === undefined || p.prefix === undefined) return false
      const { min, max } = subnetRange(p)
      return p.prefix >= min && p.prefix <= max
    }
    case 'trace': {
      const ids = new Set((p.nodes ?? []).map((n) => n.id))
      const hops = p.hops ?? []
      return ids.size >= 2 && hops.length >= 1 && hops.every((h) => ids.has(h.at) && (!h.ask || ids.has(h.ask.answer)))
    }
    default: return true
  }
}

/** Mischt, bis die Reihenfolge nicht mehr der Ausgangsreihenfolge entspricht (ab 2 Elementen) */
export function shuffleAway<T>(xs: T[], rng: () => number): T[] {
  const r = [...xs]
  if (r.length < 2) return r
  for (let tries = 0; tries < 50; tries++) {
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [r[i], r[j]] = [r[j]!, r[i]!]
    }
    if (r.some((x, i) => x !== xs[i])) return r
  }
  // Zufall ungünstig (etwa ein fester Testwert): einmal rotieren
  return [...xs.slice(1), xs[0]!]
}

/** sort: welche Positionen stimmen? */
export const sortMarks = (order: string[], solution: string[]): boolean[] => order.map((id, i) => solution[i] === id)

/** match: linke ID → ob das gebildete Paar stimmt (rechte Seite über die Paar-ID) */
export function matchMarks(pairs: Record<string, string>): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const [left, right] of Object.entries(pairs)) out[left] = left === right
  return out
}
