// Prüfung und Lösungslogik der Erkunden-Schritte ab App 0.5.0 (sort, match, subnet, trace)
// und ab App 0.7.0 (fill, bugline, stepper, gitgraph, sequence, estimate); ab 0.8.0 siehe steps08.ts.
// Die strenge Prüfung macht tools/validate-content.js im App-Repo; hier nur, was die Darstellung braucht.
// Ein Schritt, der das nicht erfüllt, wird übersprungen wie ein unbekannter Typ.

import type { EstimateSpec, GitGraph, LessonStep } from './content'
import { playable08 } from './steps08'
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
    case 'fill': {
      const f = p.fill
      if (!f) return false
      const ids = fillIds(f.code)
      const blanks = f.blanks.map((b) => b.id)
      return ids.length >= 1 && unique(ids) && unique(blanks) && blanks.length === ids.length && ids.every((id) => blanks.includes(id))
        && unique(f.tiles) && f.blanks.every((b) => f.tiles.includes(b.answer))
    }
    case 'bugline': {
      const b = p.bugline
      if (!b) return false
      const n = codeLines(b.code).length
      return n >= 2 && b.answer >= 1 && b.answer <= n
    }
    case 'stepper': {
      const s = p.stepper
      if (!s || s.vars.length < 1 || !unique(s.vars) || s.frames.length < 1) return false
      const lines = s.code === undefined ? 0 : codeLines(s.code).length
      return s.frames.every((f) => s.vars.every((v) => f.values[v] !== undefined)
        && (s.code === undefined || (f.line !== undefined && f.line >= 1 && f.line <= lines))
        && (!f.ask || (s.vars.includes(f.ask.var) && f.ask.options.length >= 2 && unique(f.ask.options)
          && f.ask.options.includes(f.ask.answer) && f.values[f.ask.var] === f.ask.answer)))
    }
    case 'gitgraph': {
      const g = p.gitgraph
      if (!g || !graphValid(g.before) || g.commands.length < 1) return false
      if (g.options) {
        const ids = g.options.map((o) => o.id)
        return g.options.length >= 2 && unique(ids) && g.answer !== undefined && ids.includes(g.answer) && g.options.every((o) => graphValid(o.graph))
      }
      return g.after !== undefined && graphValid(g.after)
    }
    case 'sequence': {
      const q = p.sequence
      if (!q) return false
      const actors = new Set(q.actors.map((a) => a.id)), ids = q.messages.map((m) => m.id)
      return actors.size >= 2 && actors.size === q.actors.length && ids.length >= 2 && unique(ids)
        && q.messages.every((m) => m.from !== m.to && actors.has(m.from) && actors.has(m.to))
        && unique(q.fixed) && q.fixed.every((id) => ids.includes(id)) && q.fixed.length < ids.length
    }
    case 'estimate': {
      const e = p.estimate
      if (!e) return false
      const t = e.tolerance
      const tolOk = (t.abs !== undefined) !== (t.factor !== undefined) && (t.abs === undefined || t.abs >= 0) && (t.factor === undefined || t.factor > 1)
      return e.min < e.answer && e.answer < e.max && (e.scale === 'lin' || e.min > 0) && tolOk
        && (e.step === undefined || e.step > 0) && (e.decimals === undefined || (e.decimals >= 0 && e.decimals <= 2))
        && estInWindow(e, estSnap(e, e.answer))
    }
    case 'buckets': case 'terminal': case 'packet': case 'sim': return playable08(p)
    default: return true
  }
}

/** Nach so vielen falschen Versuchen erscheint „Lösung zeigen“ (nur Schritte ab 0.7.0; terminal, packet: je Turn bzw. Frage) */
export const SOLUTION_AFTER = 2

// MARK: Code (fill, bugline, stepper)

export const codeLines = (code: string): string[] => code.replace(/\r\n?/g, '\n').split('\n')

const BLANK = /\{\{([a-z0-9]+)\}\}/g

/** Lücken-IDs in der Reihenfolge, in der sie im Code stehen */
export const fillIds = (code: string): string[] => [...code.matchAll(BLANK)].map((m) => m[1]!)

/** Eine Code-Zeile, zerlegt in Text und Lücken */
export type FillPart = { text: string } | { blank: string }
export function fillParts(line: string): FillPart[] {
  const out: FillPart[] = []
  let last = 0
  for (const m of line.matchAll(BLANK)) {
    if (m.index! > last) out.push({ text: line.slice(last, m.index) })
    out.push({ blank: m[1]! })
    last = m.index! + m[0].length
  }
  if (last < line.length) out.push({ text: line.slice(last) })
  return out
}

/** fill: je Lücke, ob der eingesetzte Text stimmt (exakter Vergleich) */
export function fillMarks(p: LessonStep, vals: Record<string, string | null>): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const b of p.fill?.blanks ?? []) out[b.id] = vals[b.id] === b.answer
  return out
}

/** stepper: Variablen, deren Wert sich gegenüber dem vorigen Frame geändert hat (erster Frame: keine) */
export function stepperChanged(p: LessonStep, i: number): Set<string> {
  const s = p.stepper, cur = s?.frames[i], prev = s?.frames[i - 1]
  if (!s || !cur || !prev) return new Set()
  return new Set(s.vars.filter((v) => cur.values[v] !== prev.values[v]))
}

// MARK: gitgraph

/** Eltern stehen vorher, Referenzen und HEAD zeigen auf Vorhandenes */
export function graphValid(g: GitGraph): boolean {
  const seen = new Set<string>()
  for (const c of g.commits) {
    if (seen.has(c.id) || c.parents.length > 2 || !c.parents.every((x) => seen.has(x))) return false
    seen.add(c.id)
  }
  return g.commits.length >= 1 && Object.values(g.refs).every((id) => seen.has(id)) && (g.refs[g.head] !== undefined || seen.has(g.head))
}

export interface GitLayout {
  /** Spuren von oben nach unten in Reihenfolge des ersten Auftretens */
  lanes: string[]
  /** x = Position in `commits`, y = Spur */
  pos: Record<string, { x: number; y: number }>
  /** Kanten vom Elter zum Kind */
  edges: { from: string; to: string }[]
  /** Branch-Namen je Commit (in der Reihenfolge von `refs`) */
  refsAt: Record<string, string[]>
  /** Commit, auf den HEAD zeigt, und ob HEAD losgelöst ist */
  headAt: string | undefined
  detached: boolean
}

export function gitLayout(g: GitGraph): GitLayout {
  const lanes: string[] = []
  const pos: GitLayout['pos'] = {}
  const edges: GitLayout['edges'] = []
  g.commits.forEach((c, x) => {
    if (!lanes.includes(c.lane)) lanes.push(c.lane)
    pos[c.id] = { x, y: lanes.indexOf(c.lane) }
    for (const p of c.parents) if (pos[p]) edges.push({ from: p, to: c.id })
  })
  const refsAt: Record<string, string[]> = {}
  for (const [name, id] of Object.entries(g.refs)) (refsAt[id] ??= []).push(name)
  const detached = g.refs[g.head] === undefined
  return { lanes, pos, edges, refsAt, headAt: detached ? (pos[g.head] ? g.head : undefined) : g.refs[g.head], detached }
}

// MARK: sequence

/** Plätze: fixe Nachrichten an ihrer Stelle, die übrigen platzierten der Reihe nach in die freien Plätze */
export function seqSlots(order: string[], fixed: string[], placed: string[]): (string | null)[] {
  let k = 0
  return order.map((id) => (fixed.includes(id) ? id : (placed[k++] ?? null)))
}

/** Erste falsche Position (0-basiert) oder -1, wenn alles stimmt; leere Plätze gelten als falsch */
export const seqFirstWrong = (slots: (string | null)[], order: string[]): number => slots.findIndex((id, i) => id !== order[i])

// MARK: estimate

const roundTo = (v: number, decimals: number) => { const f = 10 ** decimals; return Math.round(v * f) / f }
/** Auf `digits` gültige Ziffern runden (1 234 → 1 200 bei 2) */
export function roundSig(v: number, digits = 2): number {
  if (v === 0 || !Number.isFinite(v)) return v
  const e = Math.floor(Math.log10(Math.abs(v))) - (digits - 1)
  // über ganze Zehnerpotenzen rechnen, damit keine Kommareste entstehen
  return e >= 0 ? Math.round(v / 10 ** e) * 10 ** e : Math.round(v * 10 ** -e) / 10 ** -e
}

/** Rastet einen Wert ein: `lin` auf Vielfache von `step` ab `min`, `log` auf 2 gültige Ziffern; nie außerhalb min…max */
export function estSnap(e: EstimateSpec, v: number): number {
  const d = e.decimals ?? 0
  const clamp = (x: number) => Math.max(e.min, Math.min(e.max, x))
  if (e.scale === 'log') return clamp(roundTo(roundSig(clamp(v)), d))
  const step = e.step ?? 1
  return clamp(roundTo(e.min + Math.round((clamp(v) - e.min) / step) * step, Math.max(d, 6)))
}

/** Ein Rastschritt nach oben (+1) oder unten (−1) */
export function estNudge(e: EstimateSpec, v: number, dir: 1 | -1): number {
  const cur = estSnap(e, v)
  if (e.scale === 'lin') return estSnap(e, cur + dir * (e.step ?? 1))
  // log: nächster Wert mit 2 gültigen Ziffern, aber nie feiner als `decimals`
  const unit = (x: number) => Math.max(10 ** (Math.floor(Math.log10(x)) - 1), 10 ** -(e.decimals ?? 0))
  const next = dir > 0 ? cur + unit(cur) : cur - unit(cur * (1 - 1e-9))
  return estSnap(e, next)
}

/** Startwert: `start` oder die Mitte des Reglerwegs (bei `log` das geometrische Mittel), eingerastet */
export function estStart(e: EstimateSpec): number {
  return estSnap(e, e.start ?? (e.scale === 'log' ? Math.sqrt(e.min * e.max) : (e.min + e.max) / 2))
}

/** Reglerstellung 0…1 ↔ Wert */
export function estToPos(e: EstimateSpec, v: number): number {
  if (e.scale === 'log') return (Math.log(v) - Math.log(e.min)) / (Math.log(e.max) - Math.log(e.min))
  return (v - e.min) / (e.max - e.min)
}
export function estFromPos(e: EstimateSpec, t: number): number {
  const x = Math.max(0, Math.min(1, t))
  return estSnap(e, e.scale === 'log' ? Math.exp(Math.log(e.min) + x * (Math.log(e.max) - Math.log(e.min))) : e.min + x * (e.max - e.min))
}

/** Liegt der Wert im Toleranzfenster? */
export function estInWindow(e: EstimateSpec, v: number): boolean {
  const eps = 1e-9 * Math.max(1, Math.abs(e.answer))
  if (e.tolerance.factor !== undefined) return v >= e.answer / e.tolerance.factor - eps && v <= e.answer * e.tolerance.factor + eps
  return Math.abs(v - e.answer) <= (e.tolerance.abs ?? 0) + eps
}

/** Ergebnis von „Prüfen“ */
export const estVerdict = (e: EstimateSpec, v: number): 'ok' | 'high' | 'low' => (estInWindow(e, v) ? 'ok' : v > e.answer ? 'high' : 'low')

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
