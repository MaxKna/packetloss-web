// Prüfung und Hilfslogik der Erkunden-Schritte ab App 0.8.0: buckets (Kategorien), terminal (Mini-Terminal),
// packet (Paket zerlegen), sim (Simulation). Die strenge Prüfung (Längen, Warnungen) macht tools/validate-content.js
// im App-Repo; hier nur, was Darstellung und Lösungslogik brauchen. Ungültige Schritte werden übersprungen.

import type { BucketsSpec, LessonStep, PacketSpec, SimSpec, TermTurn } from './content'

const unique = (xs: string[]) => new Set(xs).size === xs.length

/** Kann die App einen Schritt ab 0.8.0 darstellen? */
export function playable08(p: LessonStep): boolean {
  switch (p.type) {
    case 'buckets': return p.buckets !== undefined && bucketsValid(p.buckets)
    case 'terminal': {
      const t = p.terminal
      return t !== undefined && t.turns.length >= 1 && t.turns.length <= 5 && t.turns.every(turnValid)
    }
    case 'packet': return p.packet !== undefined && packetValid(p.packet)
    case 'sim': return p.sim !== undefined && simValid(p.sim)
    default: return true
  }
}

// MARK: buckets

function bucketsValid(b: BucketsSpec): boolean {
  const ids = b.buckets.map((x) => x.id)
  return b.buckets.length >= 2 && b.buckets.length <= 4 && unique(ids)
    && b.items.length >= 2 && unique(b.items.map((x) => x.id)) && b.items.every((x) => ids.includes(x.bucket))
}

/** Element-id → ob es im richtigen Eimer liegt (nur einsortierte) */
export function bucketMarks(b: BucketsSpec, place: Record<string, string>): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const it of b.items) if (place[it.id] !== undefined) out[it.id] = place[it.id] === it.bucket
  return out
}

// MARK: terminal

function turnValid(t: TermTurn): boolean {
  const cmds = t.options.map((o) => o.cmd)
  return t.options.length >= 2 && t.options.length <= 4 && unique(cmds) && cmds.every((c) => c.trim() !== '' && !/[\r\n]/.test(c))
    && t.options.filter((o) => o.ok).length === 1
}

/** Der richtige Befehl eines Turns */
export const termAnswer = (t: TermTurn): string => t.options.find((o) => o.ok)?.cmd ?? ''

/** Prompt vor jedem Befehl (Standard `$`) */
export const termPrompt = (p: LessonStep): string => p.terminal?.prompt ?? '$'

// MARK: packet

/** Platz eines Felds im Raster (0-basiert); `rows` > 1 bei mehrzeiligen Feldern */
export interface PacketCell { id: string; row: number; col: number; span: number; rows: number }

/**
 * Legt die Felder von links oben ins Raster. Ein Feld passt in den Rest der Zeile, oder es beginnt am Zeilenanfang
 * und `span` ist ein Vielfaches von `width` (mehrzeilig). Sonst undefined.
 */
export function packetLayout(pk: Pick<PacketSpec, 'width' | 'fields'>): { cells: PacketCell[]; rows: number } | undefined {
  const w = pk.width
  if (!Number.isInteger(w) || w < 1 || w > 32) return undefined
  const cells: PacketCell[] = []
  let row = 0, col = 0
  for (const f of pk.fields) {
    if (!Number.isInteger(f.span) || f.span < 1) return undefined
    if (f.span <= w - col) {
      cells.push({ id: f.id, row, col, span: f.span, rows: 1 })
      col += f.span
      if (col === w) { row += 1; col = 0 }
    } else if (col === 0 && f.span % w === 0) {
      const n = f.span / w
      cells.push({ id: f.id, row, col: 0, span: w, rows: n })
      row += n
    } else return undefined
  }
  return { cells, rows: row + (col > 0 ? 1 : 0) }
}

function packetValid(pk: PacketSpec): boolean {
  const ids = pk.fields.map((f) => f.id)
  return pk.fields.length >= 2 && pk.fields.length <= 24 && unique(ids) && packetLayout(pk) !== undefined
    && pk.asks.length >= 1 && pk.asks.length <= 6 && pk.asks.every((a) => ids.includes(a.answer))
}

/** Zahlen des Lineals über dem Raster: alle bis 16 Spalten, darüber jede 8. und die letzte */
export function packetRuler(width: number): number[] {
  const all = Array.from({ length: width }, (_, i) => i)
  return width <= 16 ? all : all.filter((i) => i % 8 === 0 || i === width - 1)
}

/**
 * Beschriftung eines Felds bei `perRow` Zeichen je Rasterzeile: passt das Etikett nicht in die Feldbreite,
 * ein Kürzel aus höchstens 4 Zeichen (3 + „…“). Voller Text steht dann im Tooltip und für Screenreader.
 */
export function shortLabel(label: string, span: number, width: number, perRow: number): string {
  const room = Math.floor((Math.min(span, width) / width) * perRow)
  if (label.length <= Math.max(room, 4)) return label
  return `${label.slice(0, 3).trimEnd()}…`
}

// MARK: sim

function simValid(s: SimSpec): boolean {
  const vals = s.control.values, ids = s.metrics.map((m) => m.id)
  const start = s.control.start ?? 0
  const a = s.ask
  const hasOpts = a.options !== undefined, hasPick = a.pick !== undefined
  const askOk = hasOpts !== hasPick && (hasOpts
    ? a.options!.length >= 2 && a.options!.length <= 4 && unique(a.options!) && a.answer !== undefined && a.options!.includes(a.answer)
    : a.pick!.length >= 1 && a.pick!.length < vals.length && unique(a.pick!) && a.pick!.every((v) => vals.includes(v)))
  return vals.length >= 2 && vals.length <= 12 && unique(vals) && Number.isInteger(start) && start >= 0 && start < vals.length
    && s.metrics.length >= 1 && s.metrics.length <= 4 && unique(ids) && s.metrics.every((m) => m.max === undefined || m.max > 0)
    && s.states.length === vals.length
    && s.states.every((st) => Object.keys(st.values).length === ids.length
      && s.metrics.every((m) => st.values[m.id] !== undefined && (m.max === undefined || typeof st.values[m.id] === 'number')))
    && askOk
}

/** Startstellung des Reglers */
export const simStart = (s: SimSpec): number => s.control.start ?? 0

/** Ist die Antwort richtig? `pick`: die Reglerstellung zählt; `options`: die gewählte Option */
export function simRight(s: SimSpec, idx: number, choice: string | null): boolean {
  if (s.ask.pick) return s.ask.pick.includes(s.control.values[idx] ?? '')
  return choice !== null && choice === s.ask.answer
}

/** Reglerstellung, auf die „Lösung zeigen“ springt: der erste Wert in `pick` */
export function simSolutionIndex(s: SimSpec): number {
  const first = s.ask.pick?.[0]
  return first === undefined ? -1 : s.control.values.indexOf(first)
}

/** Balkenbreite in Prozent (0…100), gekappt */
export const simBar = (value: number, max: number): number => Math.max(0, Math.min(100, (value / max) * 100))

/** Zahl deutsch formatiert (Dezimalkomma, Tausenderpunkt, höchstens 2 Nachkommastellen); Text bleibt Text */
export const fmtSim = (v: number | string): string =>
  typeof v === 'number' ? new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(v) : v
