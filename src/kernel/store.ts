// Lernstand im Browser (localStorage). Port von Kernel/Model/Store.swift.
// Ereignisse werden nur angehängt, nie geändert. Der Lernstand pro Atom wird daraus berechnet.

export type EventKind = 'grade' | 'known' | 'seed' | 'lesson'

/** Ein Ereignis im Lernverlauf (entspricht ReviewEvent, Schema 2). */
export interface ReviewEvent {
  id: string
  /** Zeitpunkt (ISO 8601) */
  at: string
  /** Simulierter Tag (Tage seit `AppState.startDate` plus Vorspulen) */
  day: number
  kind: EventKind
  atomId: string
  ok: boolean
  variant: number
  /** Stabile Varianten-ID aus dem Inhalt (Format 2) */
  variantId: string
  /** Neu gelernt nach „Entdecken überspringen“: Start bei S = 5 */
  boost: boolean
  /** Abfrage war eine fällige Wiederholung (für den Git-Graphen) */
  review: boolean
  /** Bei `lesson`: Abschnitt und Lektion */
  section: string
  lesson: number
  /** Bei `seed`: Startwerte (die Web-App legt keine an, liest sie aber) */
  seedS: number
  seedReps: number
  seedLapses: number
}

/** Einstellungen und Tageszähler. Anders als iOS ohne Beispielwerte: alles startet bei 0. */
export interface AppState {
  /** Beginn des ersten Tages (lokale Mitternacht, ISO 8601) */
  startDate: string
  /** Debug: „Tag vorspulen“ addiert hier einen Tag */
  dayOffset: number
  xp: number
  streak: number
  lastStreakDay: number
  /** Tage, an denen der Streak gezählt hat */
  streakHistory: number[]
  langs: string[]
  codeTab: string
  path: string
  xpDayDay: number
  xpDayValue: number
  /** Abschnitt → "active" | "done" */
  courses: Record<string, string>
  watch: string[]
  /** Ergebnis der Kurs-Einstufung pro Lektion: known | partial | new */
  place?: string[]
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Ganze Kalendertage zwischen zwei Daten (lokal, sommerzeitfest) */
export function daysBetween(a: Date, b: Date): number {
  const x = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const y = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((y - x) / 86_400_000)
}

export function freshState(now: Date = new Date()): AppState {
  return {
    startDate: startOfDay(now).toISOString(),
    dayOffset: 0,
    xp: 0,
    streak: 0,
    lastStreakDay: -1,
    streakHistory: [],
    langs: ['py'],
    codeTab: 'py',
    path: 'algo',
    xpDayDay: -999,
    xpDayValue: 0,
    courses: {},
    watch: [],
  }
}

/** UUID auch ohne sicheren Kontext (http im Heimnetz: dort fehlt crypto.randomUUID) */
export function uuid(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') {
    try { return c.randomUUID() } catch { /* unsicherer Kontext */ }
  }
  const b = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function newEvent(kind: EventKind, day: number, atomId = '', at: Date = new Date()): ReviewEvent {
  return {
    id: uuid(), at: at.toISOString(), day, kind, atomId, ok: false, variant: 0, variantId: '', boost: false,
    review: false, section: '', lesson: 0, seedS: 0, seedReps: 0, seedLapses: 0,
  }
}

// MARK: Einlesen (tolerant: fehlende Felder bekommen Standardwerte wie in SwiftData)

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const s = (v: unknown, d: string) => (typeof v === 'string' ? v : d)
const b = (v: unknown) => v === true
const strs = (v: unknown, d: string[]) => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : d)
const kinds: EventKind[] = ['grade', 'known', 'seed', 'lesson']

export function parseEvent(v: unknown): ReviewEvent | undefined {
  if (!isObj(v)) return undefined
  const kind = kinds.includes(v.kind as EventKind) ? (v.kind as EventKind) : 'grade'
  const at = s(v.at, '')
  if (!at || Number.isNaN(Date.parse(at)) || typeof v.day !== 'number') return undefined
  return {
    id: s(v.id, uuid()), at, day: Math.trunc(n(v.day, 0)), kind, atomId: s(v.atomId, ''), ok: b(v.ok),
    variant: Math.trunc(n(v.variant, 0)), variantId: s(v.variantId, ''), boost: b(v.boost), review: b(v.review),
    section: s(v.section, ''), lesson: Math.trunc(n(v.lesson, 0)),
    seedS: n(v.seedS, 0), seedReps: Math.trunc(n(v.seedReps, 0)), seedLapses: Math.trunc(n(v.seedLapses, 0)),
  }
}

export function parseState(v: unknown, now: Date = new Date()): AppState {
  const d = freshState(now)
  if (!isObj(v)) return d
  const courses: Record<string, string> = {}
  if (isObj(v.courses)) for (const [k, x] of Object.entries(v.courses)) if (typeof x === 'string') courses[k] = x
  const st: AppState = {
    startDate: typeof v.startDate === 'string' && !Number.isNaN(Date.parse(v.startDate)) ? v.startDate : d.startDate,
    dayOffset: Math.trunc(n(v.dayOffset, 0)),
    xp: Math.trunc(n(v.xp, 0)),
    streak: Math.trunc(n(v.streak, 0)),
    lastStreakDay: Math.trunc(n(v.lastStreakDay, -1)),
    streakHistory: Array.isArray(v.streakHistory) ? v.streakHistory.filter((x): x is number => typeof x === 'number') : [],
    langs: strs(v.langs, d.langs),
    codeTab: s(v.codeTab, d.codeTab),
    path: s(v.path, d.path),
    xpDayDay: Math.trunc(n(v.xpDayDay, -999)),
    xpDayValue: Math.trunc(n(v.xpDayValue, 0)),
    courses,
    watch: strs(v.watch, []),
  }
  if (Array.isArray(v.place)) st.place = strs(v.place, [])
  return st
}

// MARK: Speicher

/** Minimale Schnittstelle von localStorage (für Tests austauschbar) */
export interface KV {
  getItem(k: string): string | null
  setItem(k: string, v: string): void
  removeItem(k: string): void
}

export const KEYS = {
  state: 'packetloss.state',
  events: 'packetloss.events',
  /** Pro Gerät eingeschaltete Add-ons (wie UserDefaults in iOS) */
  addons: 'packetloss.addons',
  /** Pro Gerät: Tagesbudget für neue Atome und Demo-Modus */
  prefs: 'packetloss.prefs',
} as const

/** Einstellungen pro Gerät, nicht im AppState */
export interface DevicePrefs { budget: number; demo: boolean }
export const budgetChoices = [6, 12, 20, 30] as const
export const defaultPrefs = (): DevicePrefs => ({ budget: 12, demo: false })

export function loadPrefs(kv: KV): DevicePrefs {
  const v = readJSON(kv, KEYS.prefs) as Partial<DevicePrefs> | undefined
  const d = defaultPrefs()
  if (!v || typeof v !== 'object') return d
  return {
    budget: typeof v.budget === 'number' && (budgetChoices as readonly number[]).includes(v.budget) ? v.budget : d.budget,
    demo: v.demo === true,
  }
}

export class MemoryKV implements KV {
  private m = new Map<string, string>()
  getItem(k: string) { return this.m.get(k) ?? null }
  setItem(k: string, v: string) { this.m.set(k, v) }
  removeItem(k: string) { this.m.delete(k) }
}

export function browserKV(): KV {
  try {
    const ls = globalThis.localStorage
    const probe = 'packetloss.probe'
    ls.setItem(probe, '1'); ls.removeItem(probe)
    return ls
  } catch {
    return new MemoryKV()
  }
}

function readJSON(kv: KV, k: string): unknown {
  try { const v = kv.getItem(k); return v === null ? undefined : JSON.parse(v) } catch { return undefined }
}

export interface Stored { state: AppState | undefined; events: ReviewEvent[]; addons: string[] }

export function load(kv: KV, now: Date = new Date()): Stored {
  const st = readJSON(kv, KEYS.state)
  const ev = readJSON(kv, KEYS.events)
  return {
    state: st === undefined ? undefined : parseState(st, now),
    events: Array.isArray(ev) ? ev.map(parseEvent).filter((e): e is ReviewEvent => e !== undefined) : [],
    addons: strs(readJSON(kv, KEYS.addons), []),
  }
}

// MARK: Sicherung (Export/Import als JSON-Datei)

export const BACKUP_FORMAT = 'packetloss-backup'

export interface Backup {
  format: typeof BACKUP_FORMAT
  version: 1
  app: string
  exportedAt: string
  state: AppState
  events: ReviewEvent[]
  addons: string[]
}

export function makeBackup(state: AppState, events: ReviewEvent[], addons: string[], app: string, now = new Date()): Backup {
  return { format: BACKUP_FORMAT, version: 1, app, exportedAt: now.toISOString(), state, events, addons }
}

export class BackupError extends Error {}

/** Prüft eine Sicherung. Wirft mit lesbarer Meldung, wenn sie nicht passt. */
export function parseBackup(text: string): { state: AppState; events: ReviewEvent[]; addons: string[] } {
  let v: unknown
  try { v = JSON.parse(text) } catch { throw new BackupError('Die Datei ist kein JSON.') }
  if (!isObj(v) || v.format !== BACKUP_FORMAT) throw new BackupError('Die Datei ist keine Packet-Loss-Sicherung.')
  if (v.version !== 1) throw new BackupError(`Sicherungsformat ${String(v.version)} wird nicht unterstützt.`)
  if (!isObj(v.state) || !Array.isArray(v.events)) throw new BackupError('Die Sicherung ist unvollständig.')
  const events = v.events.map(parseEvent)
  if (events.some((e) => e === undefined)) throw new BackupError('Die Sicherung enthält ungültige Ereignisse.')
  return { state: parseState(v.state), events: events as ReviewEvent[], addons: strs(v.addons, []) }
}
