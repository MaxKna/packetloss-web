// Inhalte als versionierte Pakete aus einer oder mehreren Quellen (content/<quelle>):
// je Quelle eine manifest.json plus ein Paket pro Abschnitt. Port von Kernel/Content/Content.swift.
// Struktur: Lernpfad → Abschnitt → Lektion (Schrittliste) → Atom (ein Konzept mit mehreren Fragevarianten).
// Atom-IDs sind stabil: Der Lernstand hängt an ihnen. Ändert sich die Bedeutung, gibt es eine neue ID.

import { isOlder } from './version'

/** Code-Snippet pro Sprache */
export type CodeByLang = Record<string, string>

export type QuestionType = 'choice' | 'fill'

/** Antwortoption mit stabiler ID. `why` erklärt, warum eine falsche Option falsch ist. */
export interface AnswerOption {
  id: string
  text: string
  correct: boolean
  why?: string
}

/** Eine Frage (Format 2): Variante eines Atoms, Einstufungs-, Vorhersage- oder Kurs-Einstufungsfrage. */
export interface Question {
  id?: string
  kind?: 'recall' | 'transfer'
  type: QuestionType
  prompt: string
  choices: AnswerOption[]
  sentence?: string
  mono: boolean
  explain: string
  /** nur bei Kurs-Einstufung */
  lesson?: number
  /** Schlüssel in manifest.code */
  codeRef?: string
  /** Geräte-Piktogramm über der Frage */
  image?: string
}

export const Q = {
  options: (q: Question): string[] => q.choices.map((c) => c.text),
  answerIndex: (q: Question): number | undefined => {
    const i = q.choices.findIndex((c) => c.correct)
    return i < 0 ? undefined : i
  },
  rightText: (q: Question): string => {
    const i = Q.answerIndex(q)
    return i === undefined ? '' : (q.choices[i]?.text ?? '')
  },
  /** Warum die gewählte Option falsch ist, falls hinterlegt */
  why: (q: Question, index: number | null | undefined): string | undefined => {
    if (index === null || index === undefined) return undefined
    const c = q.choices[index]
    return c && !c.correct ? c.why : undefined
  },
}

export interface Atom {
  id: string
  topic: string
  title: string
  concept: string
  rev: number
  requires: string[]
  qs: Question[]
}

export interface NameItem { symbol: string; name: string; desc: string; image?: string }
/** Gerät in einem Netzplan; x und y relativ (0…1) zur Zeichenfläche */
export interface TopoNode { id: string; kind: string; label: string; x: number; y: number; info?: string }
/** Verbindung; `style` "wifi" zeichnet gestrichelt, "vpn" in Akzentfarbe */
export interface TopoLink { a: string; b: string; label?: string; style?: string }
/** Frage zum Netzplan: das richtige Gerät antippen (wird nicht bewertet) */
export interface TopoAsk { prompt: string; answer: string; explain?: string }

/** Eintrag im Schritt „sort“; die Liste im Paket steht in der richtigen Reihenfolge */
export interface SortItem { id: string; text: string }
/** Paar im Schritt „match“: links fest, rechts gemischt */
export interface MatchPair { id: string; left: string; right: string }
/** Frage im Schritt „subnet“: das passende Präfix einstellen */
export interface SubnetAsk { prompt: string; prefix: number; explain?: string }
/** Station im Schritt „trace“; `ask` verlangt vor dem Weitergehen das richtige Gerät */
export interface TraceHop { at: string; text: string; ask?: TopoAsk }

// Schritte ab App 0.7.0 (fill, bugline, stepper, gitgraph, sequence, estimate). Felder, deren Form sich je Typ
// unterscheidet (`code`, `answer`, `options` …), liegen in einem eigenen Objekt pro Typ.

/** Lücke `{{id}}` im Schritt „fill“ */
export interface FillBlank { id: string; answer: string; hint?: string }
export interface FillSpec { code: string; blanks: FillBlank[]; tiles: string[] }
/** Schritt „bugline“: `answer` ist die fehlerhafte Zeile (1-basiert), `notes` je Zeilennummer */
export interface BuglineSpec { code: string; answer: number; notes?: Record<string, string>; fix?: string }
/** Frage in einem Frame des Schritts „stepper“ */
export interface StepperAsk { var: string; options: string[]; answer: string; why?: string }
export interface StepperFrame { line?: number; values: Record<string, string>; text?: string; stack?: string[]; ask?: StepperAsk }
export interface StepperSpec { code?: string; vars: string[]; frames: StepperFrame[] }
/** Commit im Schritt „gitgraph“; `lane` ist der Name der Spur */
export interface GitCommit { id: string; lane: string; parents: string[]; msg?: string }
export interface GitGraph { commits: GitCommit[]; refs: Record<string, string>; head: string }
export interface GitOption { id: string; graph: GitGraph; why?: string }
/** Schritt „gitgraph“: mit `options` eine Vorhersage, sonst „Ausführen“ von `before` nach `after` */
export interface GitgraphSpec { before: GitGraph; after?: GitGraph; commands: string[]; options?: GitOption[]; answer?: string }
export interface SeqActor { id: string; label: string }
export interface SeqMessage { id: string; from: string; to: string; text: string }
/** Schritt „sequence“: `messages` in richtiger Reihenfolge, `fixed` stehen von Anfang an */
export interface SequenceSpec { actors: SeqActor[]; messages: SeqMessage[]; fixed: string[] }
/** Schritt „estimate“: Regler zwischen `min` und `max` */
export interface EstimateSpec {
  prompt: string; min: number; max: number; scale: 'lin' | 'log'; unit?: string; answer: number
  tolerance: { abs?: number; factor?: number }; start?: number; step?: number; decimals?: number
}

// Schritte ab App 0.8.0 (buckets, terminal, packet, sim), ebenfalls je Typ in einem eigenen Objekt.

/** Schritt „buckets“: Elemente in Kategorien sortieren; `bucket` ist die id des richtigen Eimers */
export interface Bucket { id: string; label: string }
export interface BucketItem { id: string; text: string; bucket: string; why?: string }
export interface BucketsSpec { buckets: Bucket[]; items: BucketItem[] }
/** Schritt „terminal“: je Turn genau eine Option mit `ok` */
export interface TermOption { cmd: string; out: string; ok: boolean; why?: string }
export interface TermTurn { task: string; options: TermOption[]; after?: string }
export interface TerminalSpec { prompt?: string; intro?: string; turns: TermTurn[] }
/** Schritt „packet“: Felder im Raster von `width` Spalten, `answer` einer Frage ist eine Feld-id */
export interface PacketField { id: string; label: string; span: number; value?: string; note?: string }
export interface PacketAsk { q: string; answer: string; why?: string }
export interface PacketSpec { name?: string; width: number; unit?: string; fields: PacketField[]; asks: PacketAsk[]; hide: boolean }
/** Schritt „sim“: ein Regler über `control.values`, je Stellung ein Zustand mit Messwerten */
export interface SimControl { label: string; unit?: string; values: string[]; start?: number }
export interface SimMetric { id: string; label: string; unit?: string; max?: number }
export interface SimState { values: Record<string, number | string>; text?: string }
/** Frage zur Simulation: entweder `options` + `answer` oder `pick` (Reglerstellungen, die richtig sind) */
export interface SimAsk { q: string; options?: string[]; answer?: string; pick?: string[]; why?: string }
export interface SimSpec { control: SimControl; metrics: SimMetric[]; states: SimState[]; ask: SimAsk }

/** Ein Schritt einer Lektion. Unbekannte Typen überspringt die App. */
export interface LessonStep {
  type: string
  question?: Question
  atoms?: string[]
  title?: string
  lead?: string
  note?: string
  count?: number
  sorted?: boolean
  target?: number
  start?: number
  items?: NameItem[]
  nodes?: TopoNode[]
  links?: TopoLink[]
  ask?: TopoAsk
  minTaps?: number
  /** Erklärung nach dem Lösen (sort, match, trace) */
  explain?: string
  /** sort: `items` aus dem Paket, in richtiger Reihenfolge */
  sortItems?: SortItem[]
  /** match */
  pairs?: MatchPair[]
  /** subnet: Adresse, Startpräfix und Reglergrenzen; `ask` heißt hier `subnetAsk` */
  address?: string
  prefix?: number
  min?: number
  max?: number
  subnetAsk?: SubnetAsk
  /** trace: Stationen des Pakets im Netzplan aus `nodes`/`links` */
  hops?: TraceHop[]
  /** Sprache des Codes (nur Etikett): fill, bugline, stepper, terminal */
  lang?: string
  fill?: FillSpec
  bugline?: BuglineSpec
  stepper?: StepperSpec
  gitgraph?: GitgraphSpec
  sequence?: SequenceSpec
  estimate?: EstimateSpec
  buckets?: BucketsSpec
  terminal?: TerminalSpec
  packet?: PacketSpec
  sim?: SimSpec
}

export const knownStepTypes = new Set(['check', 'explore.cardSearch', 'explore.doubling', 'predict', 'name', 'quiz', 'topology', 'sort', 'match', 'subnet', 'trace',
  'fill', 'bugline', 'stepper', 'gitgraph', 'sequence', 'estimate', 'buckets', 'terminal', 'packet', 'sim'])

export interface Lesson {
  t?: string
  k: string
  min: number
  /** Aus dem Paket, nur bei spielbaren Lektionen */
  steps?: LessonStep[]
}

export interface Section {
  id: string
  name: string
  sub: string
  level: string
  prereq: string[]
  art: string
  soon: boolean
  desc: string
  learn?: string[]
  lessons: Lesson[]
}

export const Sec = {
  /** Platzhalter für einen Abschnitt, den es nicht (mehr) gibt */
  missing: (id: string): Section => ({ id, name: '', sub: '', level: '', prereq: [], art: '', soon: false, desc: '', lessons: [] }),
  minutes: (s: Section) => s.lessons.reduce((a, l) => a + l.min, 0),
  allReal: (s: Section) => s.lessons.every((l) => l.t !== undefined),
  firstPlayable: (s: Section): number | undefined => {
    const i = s.lessons.findIndex((l) => l.steps !== undefined)
    return i < 0 ? undefined : i
  },
  isPlayable: (s: Section, i: number) => s.lessons[i]?.steps !== undefined,
}

export interface LearningPath {
  id: string
  name: string
  short: string
  color: string
  art: string
  desc: string
  sections: string[]
}

export interface Lang { id: string; name: string }

export interface Brand {
  /** Hex ohne Raute, für helles und dunkles Erscheinungsbild */
  color: string
  colorDark: string
  wordmark?: string
  serif?: boolean
  logo?: string
}

/** Add-on: ergänzt einen bestehenden Lernpfad um eigene Abschnitte. */
export interface Addon {
  id: string
  name: string
  publisher: string
  desc: string
  path: string
  sections: { id: string; after?: string }[]
  brand?: Brand
}

export interface PackRef { section: string; file: string; version: number; sha256?: string; bytes?: number }

export interface Manifest {
  format: number
  id: string
  sample?: boolean
  version: number
  minApp?: string
  paths?: LearningPath[]
  sections: Section[]
  langs?: Lang[]
  code?: Record<string, CodeByLang>
  tips?: Record<string, string>
  packs: PackRef[]
  addons?: Addon[]
}

export interface PackAtom { id: string; rev: number; status: string; concept: string; title: string; requires: string[]; variants: Question[] }
export interface PackLesson { index: number; steps: LessonStep[] }
export interface Pack { section: string; version: number; atoms: PackAtom[]; lessons?: PackLesson[]; placement?: Question[] }

// MARK: Lesen (entspricht Decodable: Pflichtfelder fehlen → nicht lesbar, Zusatzfelder werden ignoriert)

export class DecodeError extends Error {}

type Obj = Record<string, unknown>
function obj(v: unknown, at: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new DecodeError(`${at}: Objekt erwartet`)
  return v as Obj
}
function str(o: Obj, k: string, at: string): string {
  const v = o[k]
  if (typeof v !== 'string') throw new DecodeError(`${at}.${k}: Text erwartet`)
  return v
}
function optStr(o: Obj, k: string, at: string): string | undefined {
  const v = o[k]
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'string') throw new DecodeError(`${at}.${k}: Text erwartet`)
  return v
}
function int(o: Obj, k: string, at: string): number {
  const v = o[k]
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new DecodeError(`${at}.${k}: Ganzzahl erwartet`)
  return v
}
function optInt(o: Obj, k: string, at: string): number | undefined {
  return o[k] === undefined || o[k] === null ? undefined : int(o, k, at)
}
function num(o: Obj, k: string, at: string): number {
  const v = o[k]
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new DecodeError(`${at}.${k}: Zahl erwartet`)
  return v
}
function optBool(o: Obj, k: string, at: string): boolean | undefined {
  const v = o[k]
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'boolean') throw new DecodeError(`${at}.${k}: Wahrheitswert erwartet`)
  return v
}
function arr<T>(o: Obj, k: string, at: string, f: (v: unknown, at: string) => T): T[] {
  const v = o[k]
  if (!Array.isArray(v)) throw new DecodeError(`${at}.${k}: Liste erwartet`)
  return v.map((x, i) => f(x, `${at}.${k}[${i}]`))
}
function optArr<T>(o: Obj, k: string, at: string, f: (v: unknown, at: string) => T): T[] | undefined {
  return o[k] === undefined || o[k] === null ? undefined : arr(o, k, at, f)
}
const strItem = (v: unknown, at: string): string => {
  if (typeof v !== 'string') throw new DecodeError(`${at}: Text erwartet`)
  return v
}
function strMap(v: unknown, at: string): Record<string, string> {
  const o = obj(v, at), out: Record<string, string> = {}
  for (const k of Object.keys(o)) out[k] = strItem(o[k], `${at}.${k}`)
  return out
}
function optStrMap(o: Obj, k: string, at: string) {
  return o[k] === undefined || o[k] === null ? undefined : strMap(o[k], `${at}.${k}`)
}
/** Nur gesetzte Felder übernehmen, damit `undefined` nicht als Wert auftaucht */
function clean<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k]
  return o
}

export function decodeOption(v: unknown, at: string): AnswerOption {
  const o = obj(v, at)
  return clean({ id: str(o, 'id', at), text: str(o, 'text', at), correct: optBool(o, 'correct', at) ?? false, why: optStr(o, 'why', at) })
}

export function decodeQuestion(v: unknown, at: string): Question {
  const o = obj(v, at)
  const type = str(o, 'type', at)
  if (type !== 'choice' && type !== 'fill') throw new DecodeError(`${at}.type: unbekannt (${type})`)
  // Unbekannte Art (aus neuerem Inhalt) nur als fehlende Beschriftung behandeln
  const kind = o.kind === 'recall' || o.kind === 'transfer' ? o.kind : undefined
  return clean({
    id: optStr(o, 'id', at),
    kind,
    type,
    prompt: str(o, 'prompt', at),
    choices: arr(o, 'options', at, decodeOption),
    sentence: optStr(o, 'sentence', at),
    mono: optStr(o, 'format', at) === 'code',
    explain: optStr(o, 'explain', at) ?? '',
    lesson: optInt(o, 'lesson', at),
    codeRef: optStr(o, 'code', at),
    image: optStr(o, 'image', at),
  })
}

function decodeTopoAsk(v: unknown, at: string): TopoAsk {
  const a = obj(v, at)
  return clean({ prompt: str(a, 'prompt', at), answer: str(a, 'answer', at), explain: optStr(a, 'explain', at) })
}

function optNum(o: Obj, k: string, at: string): number | undefined {
  return o[k] === undefined || o[k] === null ? undefined : num(o, k, at)
}

function decodeGraph(v: unknown, at: string): GitGraph {
  const g = obj(v, at)
  return {
    commits: arr(g, 'commits', at, (x, a) => {
      const c = obj(x, a)
      return clean({ id: str(c, 'id', a), lane: str(c, 'lane', a), parents: optArr(c, 'parents', a, strItem) ?? [], msg: optStr(c, 'msg', a) })
    }),
    refs: optStrMap(g, 'refs', at) ?? {},
    head: str(g, 'head', at),
  }
}

/** Typeigene Felder der Schritte ab 0.7.0 und 0.8.0 */
function decodeNew(o: Obj, type: string, at: string): Partial<LessonStep> {
  switch (type) {
    case 'fill': return {
      fill: {
        code: str(o, 'code', at),
        blanks: arr(o, 'blanks', at, (x, a) => { const b = obj(x, a); return clean({ id: str(b, 'id', a), answer: str(b, 'answer', a), hint: optStr(b, 'hint', a) }) }),
        tiles: arr(o, 'tiles', at, strItem),
      },
    }
    case 'bugline': return {
      bugline: clean({ code: str(o, 'code', at), answer: int(o, 'answer', at), notes: optStrMap(o, 'notes', at), fix: optStr(o, 'fix', at) }),
    }
    case 'stepper': return {
      stepper: clean({
        code: optStr(o, 'code', at),
        vars: arr(o, 'vars', at, strItem),
        frames: arr(o, 'frames', at, (x, a) => {
          const f = obj(x, a)
          const ask = f.ask === undefined || f.ask === null ? undefined : (() => {
            const q = obj(f.ask, `${a}.ask`), w = `${a}.ask`
            return clean({ var: str(q, 'var', w), options: arr(q, 'options', w, strItem), answer: str(q, 'answer', w), why: optStr(q, 'why', w) })
          })()
          return clean({ line: optInt(f, 'line', a), values: strMap(f.values, `${a}.values`), text: optStr(f, 'text', a), stack: optArr(f, 'stack', a, strItem), ask })
        }),
      }),
    }
    case 'gitgraph': return {
      gitgraph: clean({
        before: decodeGraph(o.before, `${at}.before`),
        after: o.after === undefined || o.after === null ? undefined : decodeGraph(o.after, `${at}.after`),
        commands: arr(o, 'commands', at, strItem),
        options: optArr(o, 'options', at, (x, a) => { const p = obj(x, a); return clean({ id: str(p, 'id', a), graph: decodeGraph(p.graph, `${a}.graph`), why: optStr(p, 'why', a) }) }),
        answer: optStr(o, 'answer', at),
      }),
    }
    case 'sequence': return {
      sequence: {
        actors: arr(o, 'actors', at, (x, a) => { const p = obj(x, a); return { id: str(p, 'id', a), label: str(p, 'label', a) } }),
        messages: arr(o, 'messages', at, (x, a) => { const m = obj(x, a); return { id: str(m, 'id', a), from: str(m, 'from', a), to: str(m, 'to', a), text: str(m, 'text', a) } }),
        fixed: optArr(o, 'fixed', at, strItem) ?? [],
      },
    }
    case 'estimate': {
      const t = obj(o.tolerance, `${at}.tolerance`), w = `${at}.tolerance`
      const sc = optStr(o, 'scale', at) ?? 'lin'
      if (sc !== 'lin' && sc !== 'log') throw new DecodeError(`${at}.scale: unbekannt (${sc})`)
      const scale: 'lin' | 'log' = sc
      return {
        estimate: clean({
          prompt: str(o, 'prompt', at), min: num(o, 'min', at), max: num(o, 'max', at), scale, unit: optStr(o, 'unit', at),
          answer: num(o, 'answer', at), tolerance: clean({ abs: optNum(t, 'abs', w), factor: optNum(t, 'factor', w) }),
          start: optNum(o, 'start', at), step: optNum(o, 'step', at), decimals: optInt(o, 'decimals', at),
        }),
      }
    }
    case 'buckets': return {
      buckets: {
        buckets: arr(o, 'buckets', at, (x, a) => { const b = obj(x, a); return { id: str(b, 'id', a), label: str(b, 'label', a) } }),
        items: arr(o, 'items', at, (x, a) => {
          const i = obj(x, a)
          return clean({ id: str(i, 'id', a), text: str(i, 'text', a), bucket: str(i, 'bucket', a), why: optStr(i, 'why', a) })
        }),
      },
    }
    case 'terminal': return {
      terminal: clean({
        prompt: optStr(o, 'prompt', at),
        intro: optStr(o, 'intro', at),
        turns: arr(o, 'turns', at, (x, a) => {
          const t = obj(x, a)
          return clean({
            task: str(t, 'task', a),
            options: arr(t, 'options', a, (y, b) => {
              const c = obj(y, b)
              return clean({ cmd: str(c, 'cmd', b), out: optStr(c, 'out', b) ?? '', ok: optBool(c, 'ok', b) ?? false, why: optStr(c, 'why', b) })
            }),
            after: optStr(t, 'after', a),
          })
        }),
      }),
    }
    case 'packet': return {
      packet: clean({
        name: optStr(o, 'name', at), width: int(o, 'width', at), unit: optStr(o, 'unit', at),
        fields: arr(o, 'fields', at, (x, a) => {
          const f = obj(x, a)
          return clean({ id: str(f, 'id', a), label: str(f, 'label', a), span: int(f, 'span', a), value: optStr(f, 'value', a), note: optStr(f, 'note', a) })
        }),
        asks: arr(o, 'asks', at, (x, a) => { const q = obj(x, a); return clean({ q: str(q, 'q', a), answer: str(q, 'answer', a), why: optStr(q, 'why', a) }) }),
        hide: optBool(o, 'hide', at) ?? false,
      }),
    }
    case 'sim': {
      const c = obj(o.control, `${at}.control`), ca = `${at}.control`
      const q = obj(o.ask, `${at}.ask`), qa = `${at}.ask`
      return {
        sim: {
          control: clean({ label: str(c, 'label', ca), unit: optStr(c, 'unit', ca), values: arr(c, 'values', ca, strItem), start: optInt(c, 'start', ca) }),
          metrics: arr(o, 'metrics', at, (x, a) => {
            const m = obj(x, a)
            return clean({ id: str(m, 'id', a), label: str(m, 'label', a), unit: optStr(m, 'unit', a), max: optNum(m, 'max', a) })
          }),
          states: arr(o, 'states', at, (x, a) => {
            const st = obj(x, a), vo = obj(st.values, `${a}.values`), values: Record<string, number | string> = {}
            for (const k of Object.keys(vo)) {
              const v = vo[k]
              if (typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))) values[k] = v
              else throw new DecodeError(`${a}.values.${k}: Zahl oder Text erwartet`)
            }
            return clean({ values, text: optStr(st, 'text', a) })
          }),
          ask: clean({ q: str(q, 'q', qa), options: optArr(q, 'options', qa, strItem), answer: optStr(q, 'answer', qa), pick: optArr(q, 'pick', qa, strItem), why: optStr(q, 'why', qa) }),
        },
      }
    }
    default: return {}
  }
}

const NEW_TYPES = new Set(['fill', 'bugline', 'stepper', 'gitgraph', 'sequence', 'estimate', 'buckets', 'terminal', 'packet', 'sim'])

function decodeStep(v: unknown, at: string): LessonStep {
  const o = obj(v, at)
  const type = str(o, 'type', at)
  // Ab 0.7.0 eigene Felder (`items`, `ask` … haben dort eine andere Form); die allgemeinen Felder (min, max, start als Ganzzahl …) gelten dort nicht
  if (NEW_TYPES.has(type)) {
    return clean({ type, title: optStr(o, 'title', at), lead: optStr(o, 'lead', at), note: optStr(o, 'note', at), explain: optStr(o, 'explain', at), lang: optStr(o, 'lang', at), ...decodeNew(o, type, at) })
  }
  // `items` und `ask` haben je nach Typ eine andere Form
  const hasAsk = o.ask !== undefined && o.ask !== null
  const ask = hasAsk && type !== 'subnet' ? decodeTopoAsk(o.ask, `${at}.ask`) : undefined
  const subnetAsk = hasAsk && type === 'subnet' ? (() => {
    const a = obj(o.ask, `${at}.ask`), w = `${at}.ask`
    return clean({ prompt: str(a, 'prompt', w), prefix: int(a, 'prefix', w), explain: optStr(a, 'explain', w) })
  })() : undefined
  const sort = type === 'sort'
  return clean({
    type,
    question: o.question === undefined || o.question === null ? undefined : decodeQuestion(o.question, `${at}.question`),
    atoms: optArr(o, 'atoms', at, strItem),
    title: optStr(o, 'title', at),
    lead: optStr(o, 'lead', at),
    note: optStr(o, 'note', at),
    count: optInt(o, 'count', at),
    sorted: optBool(o, 'sorted', at),
    target: optInt(o, 'target', at),
    start: optInt(o, 'start', at),
    sortItems: sort ? arr(o, 'items', at, (x, a) => { const i = obj(x, a); return { id: str(i, 'id', a), text: str(i, 'text', a) } }) : undefined,
    items: sort ? undefined : optArr(o, 'items', at, (x, a) => {
      const i = obj(x, a)
      return clean({ symbol: str(i, 'symbol', a), name: str(i, 'name', a), desc: str(i, 'desc', a), image: optStr(i, 'image', a) })
    }),
    nodes: optArr(o, 'nodes', at, (x, a) => {
      const n = obj(x, a)
      return clean({ id: str(n, 'id', a), kind: str(n, 'kind', a), label: str(n, 'label', a), x: num(n, 'x', a), y: num(n, 'y', a), info: optStr(n, 'info', a) })
    }),
    links: optArr(o, 'links', at, (x, a) => {
      const l = obj(x, a)
      return clean({ a: str(l, 'a', a), b: str(l, 'b', a), label: optStr(l, 'label', a), style: optStr(l, 'style', a) })
    }),
    ask,
    minTaps: optInt(o, 'minTaps', at),
    explain: optStr(o, 'explain', at),
    pairs: optArr(o, 'pairs', at, (x, a) => { const p = obj(x, a); return { id: str(p, 'id', a), left: str(p, 'left', a), right: str(p, 'right', a) } }),
    address: optStr(o, 'address', at),
    prefix: optInt(o, 'prefix', at),
    min: optInt(o, 'min', at),
    max: optInt(o, 'max', at),
    subnetAsk,
    hops: optArr(o, 'hops', at, (x, a) => {
      const h = obj(x, a)
      return clean({ at: str(h, 'at', a), text: str(h, 'text', a), ask: h.ask === undefined || h.ask === null ? undefined : decodeTopoAsk(h.ask, `${a}.ask`) })
    }),
  })
}

function decodeLesson(v: unknown, at: string): Lesson {
  const o = obj(v, at)
  return clean({ t: optStr(o, 't', at), k: str(o, 'k', at), min: int(o, 'min', at), steps: optArr(o, 'steps', at, decodeStep) })
}

function decodeSection(v: unknown, at: string): Section {
  const o = obj(v, at)
  return clean({
    id: str(o, 'id', at), name: str(o, 'name', at), sub: str(o, 'sub', at), level: str(o, 'level', at),
    prereq: arr(o, 'prereq', at, strItem), art: str(o, 'art', at), soon: optBool(o, 'soon', at) ?? false,
    desc: str(o, 'desc', at), learn: optArr(o, 'learn', at, strItem), lessons: arr(o, 'lessons', at, decodeLesson),
  })
}

function decodePath(v: unknown, at: string): LearningPath {
  const o = obj(v, at)
  return {
    id: str(o, 'id', at), name: str(o, 'name', at), short: str(o, 'short', at), color: str(o, 'color', at),
    art: str(o, 'art', at), desc: str(o, 'desc', at), sections: arr(o, 'sections', at, strItem),
  }
}

function decodeAddon(v: unknown, at: string): Addon {
  const o = obj(v, at)
  const brand = o.brand === undefined || o.brand === null ? undefined : (() => {
    const b = obj(o.brand, `${at}.brand`), a = `${at}.brand`
    return clean({ color: str(b, 'color', a), colorDark: str(b, 'colorDark', a), wordmark: optStr(b, 'wordmark', a), serif: optBool(b, 'serif', a), logo: optStr(b, 'logo', a) })
  })()
  return clean({
    id: str(o, 'id', at), name: str(o, 'name', at), publisher: str(o, 'publisher', at), desc: str(o, 'desc', at),
    path: str(o, 'path', at),
    sections: arr(o, 'sections', at, (x, a) => { const p = obj(x, a); return clean({ id: str(p, 'id', a), after: optStr(p, 'after', a) }) }),
    brand,
  })
}

export function decodeManifest(v: unknown): Manifest {
  const at = 'manifest', o = obj(v, at)
  let code: Record<string, CodeByLang> | undefined
  if (o.code !== undefined && o.code !== null) {
    const c = obj(o.code, `${at}.code`)
    code = {}
    for (const k of Object.keys(c)) code[k] = strMap(c[k], `${at}.code.${k}`)
  }
  return clean({
    format: int(o, 'format', at),
    id: str(o, 'id', at),
    sample: optBool(o, 'sample', at),
    version: int(o, 'version', at),
    minApp: optStr(o, 'minApp', at),
    paths: optArr(o, 'paths', at, decodePath),
    sections: arr(o, 'sections', at, decodeSection),
    langs: optArr(o, 'langs', at, (x, a) => { const l = obj(x, a); return { id: str(l, 'id', a), name: str(l, 'name', a) } }),
    code,
    tips: optStrMap(o, 'tips', at),
    packs: arr(o, 'packs', at, (x, a) => {
      const p = obj(x, a)
      return clean({ section: str(p, 'section', a), file: str(p, 'file', a), version: int(p, 'version', a), sha256: optStr(p, 'sha256', a), bytes: optInt(p, 'bytes', a) })
    }),
    addons: optArr(o, 'addons', at, decodeAddon),
  })
}

export function decodePack(v: unknown, file: string): Pack {
  const at = file, o = obj(v, at)
  return clean({
    section: str(o, 'section', at),
    version: int(o, 'version', at),
    atoms: arr(o, 'atoms', at, (x, a) => {
      const p = obj(x, a)
      return {
        id: str(p, 'id', a), rev: int(p, 'rev', a), status: str(p, 'status', a), concept: str(p, 'concept', a),
        title: str(p, 'title', a), requires: arr(p, 'requires', a, strItem), variants: arr(p, 'variants', a, decodeQuestion),
      }
    }),
    lessons: optArr(o, 'lessons', at, (x, a) => { const l = obj(x, a); return { index: int(l, 'index', a), steps: arr(l, 'steps', a, decodeStep) } }),
    placement: optArr(o, 'placement', at, decodeQuestion),
  })
}

// MARK: Quelle

export type Origin = 'bundle'

export class Invalid extends Error {
  constructor(public reason: string) { super(reason) }
}

/** Eine gelesene, in sich vollständige Paketquelle. */
export interface ContentSource {
  id: string
  origin: Origin
  manifest: Manifest
  packs: Pack[]
}
const isSample = (s: ContentSource) => s.manifest.sample === true
const hasPaths = (s: ContentSource) => (s.manifest.paths ?? []).length > 0

/** Höchstes Manifest-Format, das diese App-Version lesen kann */
export const supportedFormat = 2

/** Nur ein Dateiname, kein Pfad */
export const isPlainFile = (f: string) => f.length > 0 && !f.includes('/') && !f.startsWith('.')
export const isValidId = (id: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)

/** Liest eine Datei als JSON. Wirft, wenn sie fehlt oder kaputt ist. */
export type ReadJSON = (path: string) => Promise<unknown>

/** Liest Manifest und alle Pakete einer Quelle (wie `ContentSource.init(dir:)`). */
export async function readSource(read: ReadJSON, id: string, appVersion: string, origin: Origin = 'bundle'): Promise<ContentSource> {
  const m = decodeManifest(await read(`${id}/manifest.json`))
  if (m.format !== supportedFormat) throw new Invalid(`Format ${m.format} nicht unterstützt`)
  if (m.id !== id) throw new Invalid(`Kennung ${m.id} passt nicht zum Ordner ${id}`)
  if (m.minApp !== undefined && isOlder(appVersion, m.minApp)) throw new Invalid(`braucht App ${m.minApp}`)
  const packs: Pack[] = []
  for (const ref of m.packs) {
    if (!isPlainFile(ref.file)) throw new Invalid(`Dateiname ${ref.file} ungültig`)
    const p = decodePack(await read(`${id}/${ref.file}`), ref.file)
    if (p.section !== ref.section || p.version !== ref.version) throw new Invalid(`${ref.file} passt nicht zum Manifest`)
    packs.push(p)
  }
  return { id, origin, manifest: m, packs }
}

/** Gelesene Stände und, für unlesbare, der Grund */
export interface Candidates {
  sources: ContentSource[]
  unreadable: { id: string; origin: Origin; reason: string }[]
}

/** Alle Quellen aus der Liste lesen; Fehler einer Quelle betreffen nur sie. */
export async function readCandidates(read: ReadJSON, ids: string[], appVersion: string): Promise<Candidates> {
  const out: Candidates = { sources: [], unreadable: [] }
  const valid = [...new Set(ids.filter(isValidId))].sort()
  const results = await Promise.all(valid.map(async (id) => {
    try { return { id, s: await readSource(read, id, appVersion) } }
    catch (e) { return { id, reason: e instanceof Invalid ? e.reason : 'nicht lesbar' } }
  }))
  for (const r of results) {
    if ('s' in r && r.s) out.sources.push(r.s)
    else out.unreadable.push({ id: r.id, origin: 'bundle', reason: (r as { reason: string }).reason })
  }
  return out
}

export interface SourceInfo { id: string; version: number; origin: Origin; isSample: boolean; packs: number }

export class NoContent extends Error {
  constructor() { super('Kein lesbarer Inhalt, auch kein Beispielinhalt') }
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const sameCode = (a: CodeByLang, b: CodeByLang) => {
  const ka = Object.keys(a), kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => a[k] === b[k])
}

/** Globaler Inhalt, zusammengesetzt aus allen Paketquellen. Eine Quelle, die nicht zu den übrigen passt,
 *  fällt als Ganzes weg. Wirft `NoContent`, wenn danach keine Lernpfade da sind. */
export class Content {
  sources: SourceInfo[] = []
  /** Abgelehnte Stände mit Grund */
  skipped: Record<string, Partial<Record<Origin, string>>> = {}
  atoms: Record<string, Atom> = {}
  atomOrder: string[] = []
  langs: Lang[] = []
  code: Record<string, CodeByLang> = {}
  tips: Record<string, string> = {}
  sections: Record<string, Section> = {}
  sectionOrder: string[] = []
  paths: LearningPath[] = []
  /** Kurs-Einstufung pro Abschnitt */
  placement: Record<string, Question[]> = {}
  addons: Addon[] = []

  /** Setzt die Quellen zusammen: erst die mit Lernpfaden, dann reine Add-ons, jeweils nach Kennung.
   *  Passt der neueste Stand einer Quelle nicht, kommt der nächstältere zum Zug. Beispiele nur ersatzweise. */
  constructor(candidates: Candidates) {
    for (const u of candidates.unreadable) (this.skipped[u.id] ??= {})[u.origin] = u.reason
    const add = (list: ContentSource[]) => {
      const byId = new Map<string, ContentSource[]>()
      for (const s of list) byId.set(s.id, [...(byId.get(s.id) ?? []), s])
      const order = [...byId.keys()].sort((x, y) => {
        const a = byId.get(x)!.some(hasPaths), b = byId.get(y)!.some(hasPaths)
        return a === b ? (x < y ? -1 : x > y ? 1 : 0) : a ? -1 : 1
      })
      for (const id of order) {
        // Bei gleicher Version gewinnt der Stand aus der App
        const versions = [...byId.get(id)!].sort((a, b) => b.manifest.version - a.manifest.version)
        for (const s of versions) {
          const reason = this.problem(s)
          if (reason) { (this.skipped[id] ??= {})[s.origin] = reason; continue }
          this.merge(s)
          break
        }
      }
    }
    add(candidates.sources.filter((s) => !isSample(s)))
    if (this.paths.length === 0) add(candidates.sources.filter(isSample))
    if (this.paths.length === 0) throw new NoContent()
  }

  /** Quellen, von denen kein Stand geladen wurde, mit Grund */
  get rejected(): Record<string, string> {
    const out: Record<string, string> = {}
    for (const [id, r] of Object.entries(this.skipped)) {
      if (this.source(id)) continue
      const reason = r.bundle
      if (reason !== undefined) out[id] = reason
    }
    return out
  }

  /** Warum eine Quelle nicht zu den bereits geladenen passt; undefined, wenn alles stimmt */
  problem(s: ContentSource): string | undefined {
    const duplicate = (ids: string[]) => { const seen = new Set<string>(); return ids.find((x) => (seen.has(x) ? true : (seen.add(x), false))) }
    const m = s.manifest, newPaths = m.paths ?? [], newAddons = m.addons ?? []
    const secIds = m.sections.map((x) => x.id), atomIds = s.packs.flatMap((p) => p.atoms.map((a) => a.id))
    let d: string | undefined
    if ((d = duplicate([...this.paths.map((p) => p.id), ...newPaths.map((p) => p.id)]))) return `Lernpfad ${d} doppelt`
    if ((d = duplicate([...this.sectionOrder, ...secIds]))) return `Abschnitt ${d} doppelt`
    if ((d = duplicate([...this.atomOrder, ...atomIds]))) return `Atom ${d} doppelt`
    if ((d = duplicate([...this.addons.map((a) => a.id), ...newAddons.map((a) => a.id)]))) return `Add-on ${d} doppelt`
    const codeClash = Object.entries(m.code ?? {}).find(([k, v]) => this.code[k] !== undefined && !sameCode(this.code[k]!, v))
    if (codeClash) return `Code-Beispiel ${codeClash[0]} doppelt`
    const own = new Set(secIds), pathIds = new Set([...this.paths.map((p) => p.id), ...newPaths.map((p) => p.id)])
    if ((d = newPaths.flatMap((p) => p.sections).find((x) => !own.has(x)))) return `Abschnitt ${d} fehlt`
    const a = newAddons.find((x) => !pathIds.has(x.path))
    if (a) return `Lernpfad ${a.path} fehlt`
    const ap = newAddons.flatMap((x) => x.sections).find((x) => !own.has(x.id))
    if (ap) return `Abschnitt ${ap.id} fehlt`
    const pk = s.packs.find((p) => !own.has(p.section))
    if (pk) return `Abschnitt ${pk.section} fehlt`
    // Jeder Abschnitt braucht einen Lernpfad, sonst hätten seine Wiederholungen keinen Platz
    const homed = new Set([...newPaths.flatMap((p) => p.sections), ...newAddons.flatMap((x) => x.sections.map((y) => y.id))])
    if ((d = secIds.find((x) => !homed.has(x)))) return `Abschnitt ${d} gehört zu keinem Lernpfad`
    // Lektionen dürfen nur vorhandene Atome abfragen
    const known = new Set([...this.atomOrder, ...atomIds])
    for (const step of s.packs.flatMap((p) => p.lessons ?? []).flatMap((l) => l.steps)) {
      if ((d = (step.atoms ?? []).find((x) => !known.has(x)))) return `Atom ${d} fehlt`
    }
    return undefined
  }

  private merge(s: ContentSource) {
    const m = s.manifest
    for (const raw of m.sections) {
      const sec = clone(raw)
      // Voraussetzungen aus einer nicht geladenen Quelle entfallen
      sec.prereq = sec.prereq.filter((p) => this.sections[p] !== undefined || m.sections.some((x) => x.id === p))
      this.sections[sec.id] = sec
      this.sectionOrder.push(sec.id)
    }
    for (const p of s.packs) {
      for (const a of p.atoms) {
        this.atoms[a.id] = { id: a.id, topic: p.section, title: a.title, concept: a.concept, rev: a.rev, requires: a.requires, qs: a.variants }
        this.atomOrder.push(a.id)
      }
      for (const l of p.lessons ?? []) {
        const sec = this.sections[p.section]
        const lesson = sec?.lessons[l.index]
        if (lesson && l.index >= 0) lesson.steps = l.steps
      }
      if (p.placement) this.placement[p.section] = p.placement
    }
    this.paths.push(...(m.paths ?? []))
    this.addons.push(...(m.addons ?? []))
    this.langs.push(...(m.langs ?? []).filter((l) => !this.langs.some((x) => x.id === l.id)))
    for (const [k, v] of Object.entries(m.code ?? {})) if (this.code[k] === undefined) this.code[k] = v
    for (const [k, v] of Object.entries(m.tips ?? {})) if (this.tips[k] === undefined) this.tips[k] = v
    this.sources.push({ id: s.id, version: m.version, origin: s.origin, isSample: isSample(s), packs: s.packs.length })
  }

  source(id: string) { return this.sources.find((s) => s.id === id) }

  get sample(): CodeByLang { return this.code.SAMPLE ?? {} }
  /** Lektionen von O-Klassen (für Texte, die sich darauf beziehen) */
  get course(): Lesson[] { return this.sections.bigo?.lessons ?? [] }

  // Nie hart zugreifen: fehlende IDs liefern Platzhalter
  section(id: string): Section { return this.sections[id] ?? Sec.missing(id) }
  atom(id: string): Atom { return this.atoms[id] ?? { id, topic: '', title: '', concept: '', rev: 0, requires: [], qs: [] } }
  path(id: string): LearningPath | undefined { return this.paths.find((p) => p.id === id) }
  /** Pfade, zu denen ein Abschnitt gehört. Add-on-Abschnitte gehören immer zum ergänzten Pfad,
   *  auch wenn das Add-on gerade nicht eingeschaltet ist. */
  pathsOf(sid: string): LearningPath[] {
    const core = this.paths.filter((p) => p.sections.includes(sid))
    if (core.length) return core
    const a = this.addonOf(sid)
    const p = a ? this.path(a.path) : undefined
    return p ? [p] : []
  }
  addonOf(sid: string): Addon | undefined { return this.addons.find((a) => a.sections.some((x) => x.id === sid)) }
  /** Lernpfade mit eingefügten Abschnitten der eingeschalteten Add-ons */
  pathsWithAddons(enabled: ReadonlySet<string>): LearningPath[] {
    return this.paths.map((P) => {
      const p = { ...P, sections: [...P.sections] }
      for (const a of this.addons) {
        if (!enabled.has(a.id) || a.path !== P.id) continue
        for (const pl of a.sections) {
          if (this.sections[pl.id] === undefined || p.sections.includes(pl.id)) continue
          const i = pl.after !== undefined ? p.sections.indexOf(pl.after) : -1
          if (i >= 0) {
            // hinter dem Ziel und hinter bereits eingefügten Add-on-Abschnitten desselben Ziels
            let j = i + 1
            while (j < p.sections.length && this.addonOf(p.sections[j]!) !== undefined) j++
            p.sections.splice(j, 0, pl.id)
          } else {
            p.sections.push(pl.id)
          }
        }
      }
      return p
    })
  }
  atomsOf(topic: string): string[] { return this.atomOrder.filter((a) => this.atoms[a]?.topic === topic) }
  pathOfAtom(a: string): string | undefined {
    const atom = this.atoms[a]
    return atom ? this.pathsOf(atom.topic)[0]?.id : undefined
  }
  codeFor(ref: string | undefined): CodeByLang | undefined { return ref === undefined ? undefined : this.code[ref] }
  langName(id: string): string { return this.langs.find((l) => l.id === id)?.name ?? id }
}

/** Lädt alle Quellen aus `content/sources.json` per fetch. */
export async function loadContent(base: string, appVersion: string, fetchFn: typeof fetch = fetch): Promise<Content> {
  const read: ReadJSON = async (path) => {
    const r = await fetchFn(`${base}/${path}`, { cache: 'no-cache' })
    if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
    return r.json()
  }
  let ids: string[] = []
  try {
    const list = obj(await read('sources.json'), 'sources.json')
    ids = arr(list, 'sources', 'sources.json', strItem)
  } catch {
    ids = ['sample']
  }
  return new Content(await readCandidates(read, ids, appVersion))
}

// Formatierung wie im Prototyp
const de = (x: number, digits = 0) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits }).format(x)
export const Fmt = {
  pad: (n: number) => (n < 10 ? `0${n}` : `${n}`),
  dur: (m: number) => {
    if (m < 90) return `${m} min`
    const h = Math.round(m / 30) / 2
    return `${de(h, 1)} h`
  },
  days: (n: number) => (n === 1 ? '1 Tag' : `${n} Tagen`),
  num: de,
  int: (x: number) => de(x),
  time: (ms: number) => {
    if (ms < 1000) return de(ms, 0) + ' ms'
    if (ms < 60000) return de(ms / 1000, 1) + ' s'
    if (ms < 3.6e6) return de(ms / 60000, 1) + ' min'
    if (ms < 8.64e7) return de(ms / 3.6e6, 1) + ' h'
    return de(ms / 8.64e7, 1) + ' Tage'
  },
}
