// Eine laufende Session: Lektion, Wiederholung oder Kurs-Einstufung. Port von Kernel/Model/SessionModel.swift.
// Lektionen kommen als Schrittliste aus dem Inhaltspaket.

import { Q, type Content, type LessonStep, type Question } from './content'
import type { Engine, StreakResult } from './engine'
import {
  codeLines, estFromPos, estNudge, estSnap, estStart, estVerdict, fillIds, fillMarks, matchMarks, playable, seqFirstWrong, seqSlots,
  shuffleAway, SOLUTION_AFTER, sortMarks, subnetRange,
} from './steps'
import { bucketMarks, simRight, simSolutionIndex, simStart } from './steps08'
import { parseIPv4, subnet } from './subnet'

export type SessionKind = 'lesson' | 'review' | 'placement' | 'showcase'

/** Rundgang im Demo-Modus: je Schritttyp ein Beispiel aus den echten Inhalten, ohne Bewertung */
export const SHOWCASE: { type: string; label: string }[] = [
  { type: 'check', label: 'Einstufungsfrage' },
  { type: 'name', label: 'Namenskarten' },
  { type: 'explore.cardSearch', label: 'Karten suchen' },
  { type: 'explore.doubling', label: 'Verdoppeln' },
  { type: 'predict', label: 'Vorhersage' },
  { type: 'topology', label: 'Netzplan' },
  { type: 'trace', label: 'Paketweg' },
  { type: 'sort', label: 'Reihenfolge' },
  { type: 'match', label: 'Zuordnen' },
  { type: 'subnet', label: 'Subnetz-Rechner' },
  { type: 'fill', label: 'Code-Lücke' },
  { type: 'bugline', label: 'Fehler finden' },
  { type: 'stepper', label: 'Schritt für Schritt' },
  { type: 'gitgraph', label: 'Git-Graph' },
  { type: 'sequence', label: 'Ablaufdiagramm' },
  { type: 'estimate', label: 'Schätzen' },
  { type: 'buckets', label: 'Kategorien' },
  { type: 'terminal', label: 'Terminal' },
  { type: 'packet', label: 'Paket zerlegen' },
  { type: 'sim', label: 'Simulation' },
  { type: 'quiz', label: 'Abfrage' },
]
export interface ShowcaseItem { type: string; label: string; section: string; lesson: number }

/** Erstes Beispiel je Schritttyp, in der Reihenfolge der Lernpfade */
export function showcaseItems(C: Content): { item: ShowcaseItem; step: Step }[] {
  const order = [...new Set([...C.paths.flatMap((p) => p.sections), ...Object.keys(C.sections)])]
  const out: { item: ShowcaseItem; step: Step }[] = []
  for (const { type, label } of SHOWCASE) {
    found: for (const sid of order) {
      const lessons = C.sections[sid]?.lessons ?? []
      for (let l = 0; l < lessons.length; l++) {
        for (const st of lessons[l]?.steps ?? []) {
          if (st.type !== type) continue
          let step: Step | undefined
          switch (st.type) {
            case 'check': case 'predict': if (st.question) step = { t: st.type, q: st.question }; break
            case 'explore.cardSearch': step = { t: 'cardSearch', p: st }; break
            case 'explore.doubling': step = { t: 'doubling', p: st }; break
            case 'name': step = { t: 'name', p: st }; break
            case 'topology': if ((st.nodes ?? []).length > 0) step = { t: 'topology', p: st }; break
            case 'sort': case 'match': case 'subnet': case 'trace':
            case 'fill': case 'bugline': case 'stepper': case 'gitgraph': case 'sequence': case 'estimate':
            case 'buckets': case 'terminal': case 'packet': case 'sim':
              if (playable(st)) step = { t: st.type, p: st }
              break
            case 'quiz': {
              const id = (st.atoms ?? []).find((a) => (C.atoms[a]?.qs.length ?? 0) > 0)
              if (id) step = { t: 'q', atom: id, v: 0, review: false, retry: false }
              break
            }
          }
          if (step) { out.push({ item: { type, label, section: sid, lesson: l }, step }); break found }
        }
      }
    }
  }
  return out
}

export type Step =
  | { t: 'check'; q: Question }          // Einstufungsfrage am Anfang der Lektion
  | { t: 'offer' }                       // Angebot aus der Kurs-Einstufung
  | { t: 'cardSearch'; p: LessonStep }   // Karten suchen, gemischt oder sortiert
  | { t: 'doubling'; p: LessonStep }     // Verdopplungs-Test
  | { t: 'name'; p: LessonStep }         // Benennen
  | { t: 'topology'; p: LessonStep }     // Netzplan erkunden, optional Gerät antippen
  | { t: 'sort'; p: LessonStep }         // in die richtige Reihenfolge bringen
  | { t: 'match'; p: LessonStep }        // zuordnen
  | { t: 'subnet'; p: LessonStep }       // Subnetz-Rechner, optional mit Frage
  | { t: 'trace'; p: LessonStep }        // einem Paket durch den Netzplan folgen
  | { t: NewStepType; p: LessonStep }    // ab 0.7.0: Code-Lücke, Fehlerzeile, Schritt für Schritt, Git-Graph, Ablauf, Schätzen;
                                         // ab 0.8.0: Kategorien, Terminal, Paket zerlegen, Simulation
  | { t: 'predict'; q: Question }        // Vorhersage, wird nicht geplant
  | { t: 'q'; atom: string; v: number; review: boolean; retry: boolean }
  | { t: 'cp'; i: number }               // Kurs-Einstufung, Frage i

/** Schritttypen ab App 0.7.0 und 0.8.0; nach SOLUTION_AFTER Fehlversuchen gibt es „Lösung zeigen“ */
export type NewStepType = 'fill' | 'bugline' | 'stepper' | 'gitgraph' | 'sequence' | 'estimate' | 'buckets' | 'terminal' | 'packet' | 'sim'
export const NEW_STEP_TYPES: readonly NewStepType[] = ['fill', 'bugline', 'stepper', 'gitgraph', 'sequence', 'estimate', 'buckets', 'terminal', 'packet', 'sim']
const isNew = (s: Step): s is { t: NewStepType; p: LessonStep } => (NEW_STEP_TYPES as readonly string[]).includes(s.t)

const EXPLORE = new Set<Step['t']>(['cardSearch', 'doubling', 'name', 'predict', 'topology', 'sort', 'match', 'subnet', 'trace', ...NEW_STEP_TYPES])
export const isExploreOrPredict = (s: Step) => EXPLORE.has(s.t)
export const isCheck = (s: Step) => s.t === 'check'

export type Rng = () => number

export class SessionModel {
  /** Abschnitt und Lektion (bei `lesson`), Abschnitt der Einstufung (bei `placement`) */
  readonly section: string
  steps: Step[] = []
  /** Rundgang: Herkunft je Schritt (parallel zu `steps`) */
  showcase: ShowcaseItem[] = []
  i = 0

  // Bewertung: nur der erste Versuch zählt
  first: Record<string, boolean> = {}
  firstOrder: string[] = []
  firstInt: Record<string, number> = {}
  xp = 0
  boost = false
  cpResults: Record<number, boolean> = {}
  readonly goalBefore: number

  // Schrittzustand
  sel: number | null = null
  checked = false
  ok: boolean | null = null
  lastGraded: number | null = null
  perm: number[] = []

  // Spiele
  cards: number[] = []
  upUnsorted: number[] = []
  upSorted: Record<number, 'higher' | 'lower' | 'hit'> = {}
  found = false
  target = 0
  lo = 0
  hi = 14
  flips = 0
  count = 8
  dn = 15
  // Netzplan
  tapped = new Set<string>()
  focusNode: string | null = null
  askPick: string | null = null
  /** Frage zum Netzplan läuft; erst ab hier zählt ein Tipp als Antwort */
  askStarted = false
  presses = 0
  lastOpDouble = false
  // sort: aktuelle Reihenfolge (IDs), gewählter Eintrag, Markierung nach „Prüfen“ (null = seit der letzten Änderung nicht geprüft)
  sortOrder: string[] = []
  sortSel: string | null = null
  sortResult: boolean[] | null = null
  sortSolved = false
  sortTries = 0
  // match: rechte Spalte (Paar-IDs, gemischt), gebildete Paare links → rechts, gewählter linker Eintrag
  matchRight: string[] = []
  matchPairs: Record<string, string> = {}
  matchSel: string | null = null
  /** Beim letzten Prüfen falsch gepaarte linke Einträge (wurden gelöst) */
  matchWrong: string[] = []
  matchSolved = false
  // subnet
  prefix = 24
  subnetMoved = false
  /** Antwort auf die Frage: null = nicht geprüft oder seither verändert */
  subnetOk: boolean | null = null
  subnetSolved = false
  // trace
  hop = 0
  /** Frage am aktuellen Hop richtig beantwortet */
  hopAnswered = false
  /** Zuletzt falsch angetipptes Gerät (für den Hinweis) */
  hopWrong: string | null = null

  // Schritte ab 0.7.0: falsche Versuche (stepper: im aktuellen Frame), gelöst, Lösung gezeigt
  fails = 0
  solved = false
  revealed = false
  // fill: eingesetzte Texte je Lücke, gewählte Lücke, Ergebnis des letzten Prüfens (nur geprüfte Lücken)
  fillVals: Record<string, string | null> = {}
  fillSel: string | null = null
  fillMarks: Record<string, boolean> | null = null
  // bugline: gewählte Zeile, als falsch geprüfte Zeilen (zuletzt geprüfte am Ende)
  bugSel: number | null = null
  bugWrong: number[] = []
  // stepper: aktueller Frame, beantwortete Frames, falsch gewählte Optionen im aktuellen Frame
  frame = 0
  frameAnswered = new Set<number>()
  frameWrong: string[] = []
  // gitgraph: Reihenfolge der Optionen, gewählte, als falsch geprüfte; ohne Optionen: ausgeführt
  gitOrder: string[] = []
  gitPick: string | null = null
  gitWrong: string[] = []
  // sequence: Vorrat (gemischt, feste Reihenfolge), platzierte nicht fixe Nachrichten in Reihenfolge, Hinweis
  seqPool: string[] = []
  seqPlaced: string[] = []
  /** Nach falschem Prüfen: so viele Nachrichten stimmten von oben (null = kein Hinweis) */
  seqGood: number | null = null
  // estimate
  estValue = 0
  estResult: 'high' | 'low' | null = null
  // Schritte ab 0.8.0
  // buckets: alle Elemente (gemischt), Element → Eimer, gewähltes Element, beim Prüfen richtige (gesperrt),
  // beim letzten Prüfen falsche (zurück im Vorrat, ✗ bis zur nächsten Bewegung)
  bkPool: string[] = []
  bkPlace: Record<string, string> = {}
  bkSel: string | null = null
  bkLocked: string[] = []
  bkWrong: string[] = []
  // terminal: aktueller Turn (= Anzahl Turns, wenn fertig), Befehle des Turns (gemischt), falsche im Turn, zuletzt falscher
  termTurn = 0
  termOrder: string[] = []
  termWrong: string[] = []
  termLast: string | null = null
  // packet: aktuelle Frage, richtig angetippte Felder, zuletzt falsch angetipptes, letzte beantwortete Frage, Feld-Info nach dem Lösen
  pkAsk = 0
  pkRight: string[] = []
  pkWrong: string | null = null
  pkLast: { ask: number; revealed: boolean } | null = null
  pkInfo: string | null = null
  // sim: Reglerstellung, gewählte Option, letztes Prüfen falsch (bis zur nächsten Änderung)
  simIdx = 0
  simChoice: string | null = null
  simWrong = false

  // Ergebnis
  finished = false
  streakResult: StreakResult | null = null
  placeRes: string[] | null = null

  /** Inhalt, mit dem die Session begann */
  readonly content: Content

  constructor(
    readonly engine: Engine,
    readonly kind: SessionKind,
    topic: string | undefined,
    pathId: string | undefined,
    readonly lessonIndex = 0,
    private rng: Rng = Math.random,
  ) {
    const C = (this.content = engine.C)
    // Rundgang: `topic` ist ein Schritttyp oder fehlt (alle Typen nacheinander)
    const tour = kind === 'showcase' ? showcaseItems(C).filter((x) => topic === undefined || x.item.type === topic) : []
    this.section = kind === 'showcase' ? (tour[0]?.item.section ?? 'bigo') : (topic ?? 'bigo')
    this.goalBefore = engine.xpToday
    switch (kind) {
      case 'showcase':
        this.steps = tour.map((x) => x.step)
        this.showcase = tour.map((x) => x.item)
        break
      case 'placement':
        this.steps = (C.placement[this.section] ?? []).map((_, i) => ({ t: 'cp', i }))
        break
      case 'lesson': {
        const steps = C.sections[this.section]?.lessons[lessonIndex]?.steps ?? []
        steps.forEach((st, idx) => {
          switch (st.type) {
            case 'check': {
              if (idx !== 0 || !st.question) return
              const pl = engine.placeResult(this.section, lessonIndex)
              if (pl === undefined) this.steps.push({ t: 'check', q: st.question })
              else if (pl !== 'new') this.steps.push({ t: 'offer' })
              return
            }
            case 'explore.cardSearch': this.steps.push({ t: 'cardSearch', p: st }); return
            case 'explore.doubling': this.steps.push({ t: 'doubling', p: st }); return
            case 'name': this.steps.push({ t: 'name', p: st }); return
            case 'topology': if ((st.nodes ?? []).length > 0) this.steps.push({ t: 'topology', p: st }); return
            case 'sort': case 'match': case 'subnet': case 'trace':
            case 'fill': case 'bugline': case 'stepper': case 'gitgraph': case 'sequence': case 'estimate':
            case 'buckets': case 'terminal': case 'packet': case 'sim':
              if (playable(st)) this.steps.push({ t: st.type, p: st })
              return
            case 'predict': if (st.question) this.steps.push({ t: 'predict', q: st.question }); return
            case 'quiz':
              for (const id of st.atoms ?? []) {
                if ((C.atoms[id]?.qs.length ?? 0) > 0) this.steps.push({ t: 'q', atom: id, v: engine.variantFor(id), review: false, retry: false })
              }
              return
            default: return // unbekannter Typ aus neuerem Inhalt: überspringen
          }
        })
        break
      }
      case 'review':
        this.steps = engine.dueAtoms()
          .filter((a) => (topic === undefined || C.atom(a).topic === topic) && (pathId === undefined || C.pathOfAtom(a) === pathId))
          .filter((a) => (C.atoms[a]?.qs.length ?? 0) > 0)
          .map((a) => ({ t: 'q', atom: a, v: engine.variantFor(a), review: true, retry: false }))
        break
    }
    this.initStep()
    if (this.steps.length === 0) this.finish()
  }

  get current(): Step | undefined { return this.steps[this.i] }
  get atEnd(): boolean { return this.i >= this.steps.length }
  get progress(): number { return this.steps.length === 0 || this.atEnd ? 1 : this.i / this.steps.length }

  question(st: Step): Question | undefined {
    const C = this.content
    switch (st.t) {
      case 'q': return C.atoms[st.atom]?.qs[st.v]
      case 'predict': case 'check': return st.q
      case 'cp': return C.placement[this.section]?.[st.i]
      default: return undefined
    }
  }

  private shuffled<T>(a: T[]): T[] {
    const r = [...a]
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [r[i], r[j]] = [r[j]!, r[i]!]
    }
    return r
  }
  private randInt(lo: number, hi: number) { return lo + Math.floor(this.rng() * (hi - lo + 1)) }

  initStep() {
    this.sel = null; this.checked = false; this.ok = null; this.lastGraded = null
    const st = this.current
    if (!st) return
    const q = this.question(st)
    if (q) {
      // Immer gemischt, auch Einstufungsfragen: sonst verrät die Position die Antwort
      this.perm = this.shuffled(q.choices.map((_, i) => i))
    }
    switch (st.t) {
      case 'cardSearch':
        this.count = st.p.count ?? 8
        if (st.p.sorted === true) this.newSortedGame()
        else {
          this.target = st.p.target ?? 37
          this.cards = this.shuffled([...this.randDistinct(this.count - 1, 10, 99, this.target), this.target])
          this.upUnsorted = []; this.found = false
        }
        break
      case 'doubling': this.dn = st.p.start ?? 15; this.presses = 0; this.lastOpDouble = false; break
      case 'topology': this.tapped = new Set(); this.focusNode = null; this.askPick = null; this.askStarted = false; break
      case 'sort':
        this.sortOrder = shuffleAway((st.p.sortItems ?? []).map((x) => x.id), this.rng)
        this.sortSel = null; this.sortResult = null; this.sortSolved = false; this.sortTries = 0
        break
      case 'match':
        this.matchRight = shuffleAway((st.p.pairs ?? []).map((x) => x.id), this.rng)
        this.matchPairs = {}; this.matchSel = null; this.matchWrong = []; this.matchSolved = false
        break
      case 'subnet':
        this.prefix = st.p.prefix ?? 24; this.subnetMoved = false; this.subnetOk = null; this.subnetSolved = false
        break
      case 'trace': this.hop = 0; this.hopAnswered = false; this.hopWrong = null; break
      default: break
    }
    if (isNew(st)) this.initNew(st.p)
  }

  private initNew(p: LessonStep) {
    this.fails = 0; this.solved = false; this.revealed = false
    if (p.fill) {
      this.fillVals = Object.fromEntries(p.fill.blanks.map((b) => [b.id, null]))
      this.fillSel = fillIds(p.fill.code)[0] ?? null; this.fillMarks = null
    }
    this.bugSel = null; this.bugWrong = []
    this.frame = 0; this.frameAnswered = new Set(); this.frameWrong = []
    if (p.gitgraph) {
      this.gitOrder = this.shuffled((p.gitgraph.options ?? []).map((o) => o.id))
      this.gitPick = null; this.gitWrong = []
    }
    if (p.sequence) {
      const q = p.sequence
      this.seqPool = shuffleAway(q.messages.map((m) => m.id).filter((id) => !q.fixed.includes(id)), this.rng)
      this.seqPlaced = []; this.seqGood = null
    }
    if (p.estimate) { this.estValue = estStart(p.estimate); this.estResult = null }
    if (p.buckets) {
      this.bkPool = shuffleAway(p.buckets.items.map((x) => x.id), this.rng)
      this.bkPlace = {}; this.bkSel = null; this.bkLocked = []; this.bkWrong = []
    }
    if (p.terminal) { this.termTurn = 0; this.initTurn(p) }
    if (p.packet) { this.pkAsk = 0; this.pkRight = []; this.pkWrong = null; this.pkLast = null; this.pkInfo = null }
    if (p.sim) { this.simIdx = simStart(p.sim); this.simChoice = null; this.simWrong = false }
  }

  /** Höchstzahl Versuche beim Halbieren: ⌈log2(n + 1)⌉ */
  get maxTries(): number { return Math.ceil(Math.log2(this.count + 1)) }

  randDistinct(k: number, lo: number, hi: number, exclude?: number): number[] {
    const set = new Set<number>()
    // Nicht mehr verlangen, als der Bereich hergibt
    const room = hi - lo + 1 - (exclude !== undefined && exclude >= lo && exclude <= hi ? 1 : 0)
    const want = Math.max(0, Math.min(k, room))
    while (set.size < want) { const v = this.randInt(lo, hi); if (v !== exclude) set.add(v) }
    return [...set]
  }

  newSortedGame() {
    this.cards = this.randDistinct(this.count, 1, 99).sort((a, b) => a - b)
    this.target = this.cards[this.randInt(0, this.cards.length - 1)] ?? 0
    this.lo = 0; this.hi = this.cards.length - 1; this.upSorted = {}; this.flips = 0; this.found = false
  }

  private changed() { this.engine.emit() }

  // MARK: Aktionen

  select(idx: number) {
    const st = this.current
    if (this.checked || !st || !this.question(st)) return
    this.sel = idx
    this.changed()
  }

  get canCheck(): boolean { return this.sel !== null }

  check() {
    const st = this.current
    const q = st && this.question(st)
    if (!st || !q) return
    const right = this.sel !== null && this.sel === Q.answerIndex(q)
    this.checked = true; this.ok = right; this.lastGraded = null
    if (st.t === 'q' && this.kind !== 'showcase') {
      const { atom, v, review } = st
      if (this.first[atom] === undefined) {
        this.first[atom] = right; this.firstOrder.push(atom)
        const d = this.engine.grade(atom, right, this.boost, v, review)
        this.lastGraded = d; this.firstInt[atom] = d
        if (right) { this.xp += 10; this.engine.addXP(10) }
      }
      if (!right) {
        // falsch: kommt in dieser Session in anderer Variante wieder
        const n = Math.max(1, this.engine.C.atoms[atom]?.qs.length ?? 1)
        this.steps.push({ t: 'q', atom, v: (v + 1) % n, review, retry: true })
      }
    }
    this.changed()
  }

  unknown() { this.sel = -1; this.checked = true; this.ok = false; this.changed() }

  cpAnswer(skip: boolean) {
    const st = this.current
    if (!st || st.t !== 'cp') return
    const q = this.question(st)
    if (!q) return
    this.cpResults[st.i] = skip ? false : this.sel === Q.answerIndex(q)
    this.next()
  }

  next() {
    this.i += 1
    if (this.i < this.steps.length) this.initStep(); else this.finish()
    this.changed()
  }

  /**
   * Darf der Entdecken-Teil übersprungen werden? Nicht in Basic-Abschnitten: Dort laufen immer alle Schritte,
   * auch nach richtiger Einstufungsfrage oder bekannter Lektion aus der Kurs-Einstufung. Ab Fortgeschritten wie bisher.
   */
  get canSkip(): boolean {
    if (this.kind === 'showcase') return false
    return (this.content.sections[this.section]?.level ?? '').trim().toLowerCase() !== 'basic'
  }

  /** Entdecken und Vorhersagen überspringen, Abfragen starten eine Stufe höher. In Basic ohne Wirkung. */
  skipExplore() {
    if (!this.canSkip) return
    this.boost = true
    this.steps = this.steps.filter((s, off) => off <= this.i || !isExploreOrPredict(s))
    this.next()
  }

  // Spiele
  flipUnsorted(idx: number) {
    if (this.found || this.upUnsorted.includes(idx)) return
    this.upUnsorted.push(idx)
    if (this.cards[idx] === this.target) this.found = true
    this.changed()
  }
  flipSorted(idx: number) {
    if (this.found || this.upSorted[idx] !== undefined || idx < this.lo || idx > this.hi) return
    this.flips += 1
    const v = this.cards[idx]!
    if (v === this.target) { this.upSorted[idx] = 'hit'; this.found = true }
    else if (v < this.target) { this.upSorted[idx] = 'higher'; this.lo = idx + 1 }
    else { this.upSorted[idx] = 'lower'; this.hi = idx - 1 }
    this.changed()
  }
  // Netzplan
  topologyExplored(p: LessonStep): boolean {
    const withInfo = (p.nodes ?? []).filter((n) => n.info !== undefined).map((n) => n.id)
    const need = Math.min(p.minTaps ?? withInfo.length, withInfo.length)
    return withInfo.filter((id) => this.tapped.has(id)).length >= need
  }
  /** Wechselt vom Erkunden zur Frage */
  startAsk(p: LessonStep) {
    if (!p.ask || !this.topologyExplored(p)) return
    this.askStarted = true; this.focusNode = null
    this.changed()
  }
  /** Phase „erkunden“: Info zeigen. Phase „fragen“: ersten Tipp als Antwort festhalten. */
  tapNode(id: string, p: LessonStep) {
    if (p.ask && this.askStarted) {
      if (this.askPick !== null) return
      this.askPick = id
      this.focusNode = p.ask.answer
    } else {
      this.tapped.add(id); this.focusNode = id
    }
    this.changed()
  }

  // sort
  /** Eintrag wählen; erneutes Antippen hebt die Wahl auf */
  selectSort(id: string) {
    if (this.sortSolved) return
    this.sortSel = this.sortSel === id ? null : id
    this.changed()
  }
  /** Verschiebt einen Eintrag um `delta` Plätze (Pfeile, Tastatur) */
  moveSort(id: string, delta: number) {
    const from = this.sortOrder.indexOf(id)
    if (from < 0) return
    this.moveSortTo(from, Math.max(0, Math.min(this.sortOrder.length - 1, from + delta)))
  }
  /** Verschiebt den Eintrag von Platz `from` nach `to` (Ziehen) */
  moveSortTo(from: number, to: number) {
    if (this.sortSolved || from === to || from < 0 || to < 0 || from >= this.sortOrder.length || to >= this.sortOrder.length) return
    const r = [...this.sortOrder]
    const [x] = r.splice(from, 1)
    r.splice(to, 0, x!)
    this.sortOrder = r; this.sortSel = x!; this.sortResult = null
    this.changed()
  }
  /** Ziehen: Eintrag `id` auf den Platz von `target`, die anderen rücken */
  dragSort(id: string, target: string) { this.moveSortTo(this.sortOrder.indexOf(id), this.sortOrder.indexOf(target)) }
  checkSort(p: LessonStep) {
    if (this.sortSolved) return
    this.sortResult = sortMarks(this.sortOrder, (p.sortItems ?? []).map((x) => x.id))
    this.sortTries += 1
    this.sortSolved = this.sortResult.every(Boolean)
    if (this.sortSolved) this.sortSel = null
    this.changed()
  }

  // match
  /** Links antippen: wählen, nochmal antippen hebt die Wahl auf; ein gepaarter Eintrag wird gelöst */
  tapLeft(id: string) {
    if (this.matchSolved) return
    this.matchWrong = []
    if (this.matchPairs[id] !== undefined) { delete this.matchPairs[id]; this.matchPairs = { ...this.matchPairs }; this.matchSel = id }
    else this.matchSel = this.matchSel === id ? null : id
    this.changed()
  }
  /** Rechts antippen: mit dem gewählten linken Eintrag paaren; ohne Wahl löst es ein bestehendes Paar */
  tapRight(rid: string) {
    if (this.matchSolved) return
    this.matchWrong = []
    const owner = Object.keys(this.matchPairs).find((l) => this.matchPairs[l] === rid)
    const next = { ...this.matchPairs }
    if (this.matchSel !== null) {
      if (owner !== undefined) delete next[owner]
      next[this.matchSel] = rid
      this.matchSel = null
    } else if (owner !== undefined) {
      delete next[owner]
    }
    this.matchPairs = next
    this.changed()
  }
  /** Ziehen: rechtes Element auf ein linkes = paaren wie Antippen links, dann rechts (bestehende Paare beider werden gelöst) */
  dragPair(left: string, rid: string) {
    if (this.matchSolved || this.matchPairs[left] === rid || !this.matchRight.includes(rid)) return
    this.matchSel = left
    this.tapRight(rid)
  }
  /** Nummer eines Paars (1, 2 …) nach der Reihenfolge links, für Farbe und Beschriftung */
  pairNumber(p: LessonStep, left: string): number | undefined {
    if (this.matchPairs[left] === undefined) return undefined
    return (p.pairs ?? []).filter((x) => this.matchPairs[x.id] !== undefined).findIndex((x) => x.id === left) + 1
  }
  get matchComplete(): boolean { return this.matchRight.length > 0 && Object.keys(this.matchPairs).length === this.matchRight.length }
  /** Prüft, wenn alle gepaart sind: falsche Paare werden markiert und gelöst */
  checkMatch() {
    if (this.matchSolved || !this.matchComplete) return
    const marks = matchMarks(this.matchPairs)
    this.matchWrong = Object.keys(marks).filter((l) => !marks[l])
    if (this.matchWrong.length === 0) this.matchSolved = true
    else {
      const next = { ...this.matchPairs }
      for (const l of this.matchWrong) delete next[l]
      this.matchPairs = next
    }
    this.matchSel = null
    this.changed()
  }

  // subnet
  subnetInfo(p: LessonStep) { return subnet(parseIPv4(p.address ?? '') ?? 0, this.prefix) }
  setPrefix(p: LessonStep, v: number) {
    if (this.subnetSolved) return
    const { min, max } = subnetRange(p)
    const n = Math.max(min, Math.min(max, Math.round(v)))
    if (n === this.prefix) return
    this.prefix = n; this.subnetMoved = true; this.subnetOk = null
    this.changed()
  }
  checkSubnet(p: LessonStep) {
    if (!p.subnetAsk || this.subnetSolved) return
    this.subnetOk = this.prefix === p.subnetAsk.prefix
    this.subnetSolved = this.subnetOk
    this.changed()
  }

  // trace
  get hopNeedsAnswer(): boolean {
    const c = this.current
    return c?.t === 'trace' && c.p.hops?.[this.hop]?.ask !== undefined && !this.hopAnswered
  }
  traceDone(p: LessonStep): boolean {
    return this.hop >= (p.hops ?? []).length - 1 && !this.hopNeedsAnswer
  }
  /** Gerät antippen: beantwortet die Frage am aktuellen Hop */
  tapTrace(id: string, p: LessonStep) {
    const ask = p.hops?.[this.hop]?.ask
    if (!ask || this.hopAnswered) return
    if (id === ask.answer) { this.hopAnswered = true; this.hopWrong = null }
    else this.hopWrong = id
    this.changed()
  }
  nextHop(p: LessonStep) {
    if (this.hopNeedsAnswer || this.hop >= (p.hops ?? []).length - 1) return
    this.hop += 1; this.hopAnswered = false; this.hopWrong = null
    this.changed()
  }

  // MARK: Schritte ab 0.7.0

  /** Falscher Versuch; ab SOLUTION_AFTER erscheint „Lösung zeigen“ */
  private fail() { this.fails += 1 }
  get canReveal(): boolean {
    const c = this.current
    if (!c || !isNew(c) || this.solved || this.fails < SOLUTION_AFTER) return false
    return c.t !== 'stepper' || this.stepperAsking
  }

  /** Setzt die richtige Lösung ein; danach Erklärung und Weiter (stepper: nur den Wert dieses Frames; terminal, packet: nur diesen Turn bzw. diese Frage) */
  reveal() {
    const c = this.current
    if (!c || !isNew(c) || !this.canReveal) return
    const p = c.p
    switch (c.t) {
      case 'fill':
        this.fillVals = Object.fromEntries((p.fill?.blanks ?? []).map((b) => [b.id, b.answer]))
        this.fillMarks = fillMarks(p, this.fillVals); this.fillSel = null
        break
      case 'bugline': this.bugSel = p.bugline?.answer ?? null; break
      case 'stepper':
        this.frameAnswered = new Set([...this.frameAnswered, this.frame]); this.frameWrong = []; this.fails = 0
        this.revealed = true
        this.changed()
        return
      case 'gitgraph': this.gitPick = p.gitgraph?.answer ?? null; break
      case 'sequence': {
        const q = p.sequence!
        this.seqPlaced = q.messages.map((m) => m.id).filter((id) => !q.fixed.includes(id)); this.seqGood = null
        break
      }
      case 'estimate': this.estValue = p.estimate!.answer; this.estResult = null; break
      case 'buckets':
        this.bkPlace = Object.fromEntries(p.buckets!.items.map((x) => [x.id, x.bucket]))
        this.bkLocked = p.buckets!.items.map((x) => x.id); this.bkWrong = []; this.bkSel = null
        break
      case 'terminal':
        // führt den richtigen Befehl aus (wandert in den Verlauf), danach der nächste Turn
        this.termAdvance(p)
        this.revealed = true
        this.changed()
        return
      case 'packet':
        this.pkAdvance(p, true)
        this.changed()
        return
      case 'sim':
        if (p.sim!.ask.pick) this.simIdx = simSolutionIndex(p.sim!)
        else this.simChoice = p.sim!.ask.answer ?? null
        this.simWrong = false
        break
    }
    this.solved = true; this.revealed = true
    this.changed()
  }

  // fill
  /** Lücke antippen: wählen; die gewählte gefüllte nochmals antippen leert sie */
  tapBlank(id: string) {
    if (this.solved || this.fillMarks?.[id] === true) return
    if (this.fillSel === id && this.fillVals[id] !== null) this.fillVals = { ...this.fillVals, [id]: null }
    else this.fillSel = id
    this.changed()
  }
  /** Kachel antippen: füllt die gewählte Lücke (sonst die erste leere), Auswahl springt zur nächsten leeren */
  tapTile(p: LessonStep, text: string) {
    if (this.solved || !p.fill) return
    const order = fillIds(p.fill.code).filter((id) => this.fillMarks?.[id] !== true)
    const target = this.fillSel ?? order.find((id) => this.fillVals[id] === null)
    if (target === undefined) return
    this.fillVals = { ...this.fillVals, [target]: text }
    const from = order.indexOf(target)
    const rest = [...order.slice(from + 1), ...order.slice(0, from)]
    this.fillSel = rest.find((id) => this.fillVals[id] === null) ?? null
    this.changed()
  }
  /** Ziehen: Baustein auf Lücke `blank` = Lücke wählen, dann Baustein antippen (überschreibt) */
  dropTile(p: LessonStep, text: string, blank: string) {
    if (this.solved || !p.fill || !(blank in this.fillVals) || this.fillMarks?.[blank] === true) return
    this.fillSel = blank
    this.tapTile(p, text)
  }
  /** Gewählte Lücke leeren (Tastatur) */
  clearBlank() {
    if (this.solved || this.fillSel === null || this.fillVals[this.fillSel] === null) return
    this.fillVals = { ...this.fillVals, [this.fillSel]: null }
    this.changed()
  }
  /** Auswahl auf die vorige/nächste Lücke (Tastatur) */
  moveBlank(p: LessonStep, dir: 1 | -1) {
    if (this.solved || !p.fill) return
    const order = fillIds(p.fill.code).filter((id) => this.fillMarks?.[id] !== true)
    if (order.length === 0) return
    const i = this.fillSel === null ? (dir > 0 ? -1 : order.length) : order.indexOf(this.fillSel)
    this.fillSel = order[(i + dir + order.length) % order.length]!
    this.changed()
  }
  get fillComplete(): boolean { return Object.values(this.fillVals).every((v) => v !== null) }
  /** Prüfen: richtige Lücken bleiben (✓), falsche werden geleert (✗) */
  checkFill(p: LessonStep) {
    if (this.solved || !this.fillComplete || !p.fill) return
    const marks = fillMarks(p, this.fillVals)
    this.fillMarks = marks
    this.solved = Object.values(marks).every(Boolean)
    if (!this.solved) {
      this.fail()
      const next = { ...this.fillVals }
      for (const [id, ok] of Object.entries(marks)) if (!ok) next[id] = null
      this.fillVals = next
      this.fillSel = fillIds(p.fill.code).find((id) => !marks[id]) ?? null
    } else this.fillSel = null
    this.changed()
  }

  // bugline
  selectLine(n: number) {
    if (this.solved) return
    this.bugSel = this.bugSel === n ? null : n
    this.changed()
  }
  /** Auswahl um eine Zeile verschieben (Tastatur) */
  moveLine(p: LessonStep, dir: 1 | -1) {
    if (this.solved || !p.bugline) return
    const n = codeLines(p.bugline.code).length
    this.bugSel = this.bugSel === null ? (dir > 0 ? 1 : n) : Math.max(1, Math.min(n, this.bugSel + dir))
    this.changed()
  }
  checkLine(p: LessonStep) {
    if (this.solved || this.bugSel === null || !p.bugline) return
    if (this.bugSel === p.bugline.answer) this.solved = true
    else { this.fail(); this.bugWrong = [...this.bugWrong.filter((x) => x !== this.bugSel), this.bugSel]; this.bugSel = null }
    this.changed()
  }

  // stepper
  /** Der aktuelle Frame fragt nach einem Wert, der noch nicht beantwortet ist */
  get stepperAsking(): boolean {
    const c = this.current
    return c?.t === 'stepper' && c.p.stepper?.frames[this.frame]?.ask !== undefined && !this.frameAnswered.has(this.frame)
  }
  stepperDone(p: LessonStep): boolean { return this.frame >= (p.stepper?.frames.length ?? 0) - 1 && !this.stepperAsking }
  pickValue(p: LessonStep, option: string) {
    const ask = p.stepper?.frames[this.frame]?.ask
    if (!ask || !this.stepperAsking || this.frameWrong.includes(option)) return
    if (option === ask.answer) { this.frameAnswered = new Set([...this.frameAnswered, this.frame]); this.frameWrong = [] }
    else { this.fail(); this.frameWrong = [...this.frameWrong, option] }
    this.changed()
  }
  /** Frame wechseln: vor nur ohne offene Frage, zurück immer */
  goFrame(p: LessonStep, dir: 1 | -1) {
    const n = p.stepper?.frames.length ?? 0
    if (dir > 0 && (this.stepperAsking || this.frame >= n - 1)) return
    if (dir < 0 && this.frame <= 0) return
    this.frame += dir; this.frameWrong = []; this.fails = 0; this.revealed = false
    this.changed()
  }

  // gitgraph
  pickGraph(id: string) {
    if (this.solved || this.gitWrong.includes(id)) return
    this.gitPick = this.gitPick === id ? null : id
    this.changed()
  }
  checkGraph(p: LessonStep) {
    if (this.solved || this.gitPick === null || !p.gitgraph) return
    if (this.gitPick === p.gitgraph.answer) this.solved = true
    else { this.fail(); this.gitWrong = [...this.gitWrong, this.gitPick]; this.gitPick = null }
    this.changed()
  }
  /** Ohne Optionen: `after` ersetzt `before` */
  runGraph(p: LessonStep) {
    if (this.solved || !p.gitgraph || p.gitgraph.options) return
    this.solved = true
    this.changed()
  }

  // sequence
  seqSlots(p: LessonStep): (string | null)[] {
    const q = p.sequence
    return q ? seqSlots(q.messages.map((m) => m.id), q.fixed, this.seqPlaced) : []
  }
  /** Vorrat in seiner (gemischten) Reihenfolge, ohne Platzierte */
  get seqAvailable(): string[] { return this.seqPool.filter((id) => !this.seqPlaced.includes(id)) }
  /** Kachel antippen: auf den nächsten freien Platz */
  placeMessage(id: string) {
    if (this.solved || this.seqPlaced.includes(id) || !this.seqPool.includes(id)) return
    this.seqPlaced = [...this.seqPlaced, id]; this.seqGood = null
    this.changed()
  }
  /** Platzierte Nachricht antippen: zurück in den Vorrat, Nachfolgende rücken auf */
  unplaceMessage(id: string) {
    if (this.solved || !this.seqPlaced.includes(id)) return
    this.seqPlaced = this.seqPlaced.filter((x) => x !== id); this.seqGood = null
    this.changed()
  }
  /**
   * Ziehen: Nachricht auf Platz `slot` (Index im Diagramm) oder mit null zurück in den Vorrat.
   * Leerer Platz: wie Antippen, also der nächste freie Platz (Plätze bleiben lückenlos).
   * Belegter Platz: die verdrängte Nachricht geht dorthin, woher die gezogene kam (anderer Platz = tauschen, Vorrat = zurück).
   */
  dropMessage(p: LessonStep, id: string, slot: number | null) {
    const q = p.sequence
    if (this.solved || !q || !this.seqPool.includes(id)) return
    if (slot === null) { this.unplaceMessage(id); return }
    const there = this.seqSlots(p)[slot]
    if (there === undefined || there === id || (there !== null && q.fixed.includes(there))) return
    if (there === null) {
      this.seqPlaced = this.seqPlaced.filter((x) => x !== id)
      this.placeMessage(id)
      return
    }
    const next = [...this.seqPlaced], from = next.indexOf(id)
    next[next.indexOf(there)] = id
    if (from >= 0) next[from] = there
    this.seqPlaced = next; this.seqGood = null
    this.changed()
  }
  get seqComplete(): boolean { return this.seqPool.length > 0 && this.seqPlaced.length === this.seqPool.length }
  /** Prüfen: ab der ersten falschen Position gehen alle nicht fixen Nachrichten zurück */
  checkSequence(p: LessonStep) {
    const q = p.sequence
    if (this.solved || !q || !this.seqComplete) return
    const order = q.messages.map((m) => m.id)
    const wrong = seqFirstWrong(this.seqSlots(p), order)
    if (wrong < 0) { this.solved = true; this.seqGood = null }
    else {
      this.fail()
      // nicht fixe Plätze vor der ersten falschen Stelle bleiben belegt
      const keep = order.slice(0, wrong).filter((id) => !q.fixed.includes(id)).length
      this.seqPlaced = this.seqPlaced.slice(0, keep)
      this.seqGood = wrong
    }
    this.changed()
  }

  // estimate
  setEstimate(p: LessonStep, v: number) {
    if (this.solved || !p.estimate) return
    const n = estSnap(p.estimate, v)
    if (n === this.estValue) return
    this.estValue = n; this.estResult = null
    this.changed()
  }
  /** Regler 0…1 */
  setEstimatePos(p: LessonStep, t: number) { if (p.estimate) this.setEstimate(p, estFromPos(p.estimate, t)) }
  nudgeEstimate(p: LessonStep, dir: 1 | -1) { if (p.estimate) this.setEstimate(p, estNudge(p.estimate, this.estValue, dir)) }
  checkEstimate(p: LessonStep) {
    // Ohne Verschieben zählt ein erneutes Prüfen nicht als weiterer Versuch
    if (this.solved || !p.estimate || this.estResult !== null) return
    const v = estVerdict(p.estimate, this.estValue)
    if (v === 'ok') { this.solved = true; this.estResult = null }
    else { this.fail(); this.estResult = v }
    this.changed()
  }

  // MARK: Schritte ab 0.8.0

  // buckets
  /** Vorrat in seiner (gemischten) Reihenfolge, ohne Einsortierte */
  get bkAvailable(): string[] { return this.bkPool.filter((id) => this.bkPlace[id] === undefined) }
  /** Kachel antippen: im Vorrat wählen (nochmal: abwählen), im Eimer zurück in den Vorrat; richtige sind gesperrt */
  tapBucketItem(id: string) {
    if (this.solved || this.bkLocked.includes(id) || !this.bkPool.includes(id)) return
    if (this.bkPlace[id] !== undefined) {
      const next = { ...this.bkPlace }
      delete next[id]
      this.bkPlace = next; this.bkSel = null; this.bkWrong = []
    } else this.bkSel = this.bkSel === id ? null : id
    this.changed()
  }
  /** Eimer antippen: die gewählte Kachel landet dort */
  dropInBucket(p: LessonStep, bucket: string) {
    if (this.solved || this.bkSel === null || !p.buckets?.buckets.some((b) => b.id === bucket)) return
    this.bkPlace = { ...this.bkPlace, [this.bkSel]: bucket }
    this.bkSel = null; this.bkWrong = []
    this.changed()
  }
  /** Ziehen: Kachel in Eimer `bucket` = Kachel wählen, dann Eimer antippen; `null` = zurück in den Vorrat */
  dragBucketItem(p: LessonStep, id: string, bucket: string | null) {
    if (this.solved || this.bkLocked.includes(id) || !this.bkPool.includes(id)) return
    if (bucket === null) { if (this.bkPlace[id] !== undefined) this.tapBucketItem(id); return }
    if (this.bkPlace[id] === bucket || !p.buckets?.buckets.some((b) => b.id === bucket)) return
    this.bkSel = id
    this.dropInBucket(p, bucket)
  }
  get bucketsComplete(): boolean { return this.bkPool.length > 0 && this.bkAvailable.length === 0 }
  /** Prüfen: richtige bleiben gesperrt liegen, falsche gehen zurück in den Vorrat (✗ + why); ein Fehler = 1 Fehlversuch */
  checkBuckets(p: LessonStep) {
    if (this.solved || !p.buckets || !this.bucketsComplete) return
    const marks = bucketMarks(p.buckets, this.bkPlace)
    const wrong = Object.keys(marks).filter((id) => !marks[id])
    this.bkLocked = [...new Set([...this.bkLocked, ...Object.keys(marks).filter((id) => marks[id])])]
    this.bkWrong = wrong; this.bkSel = null
    if (wrong.length === 0) this.solved = true
    else {
      this.fail()
      const next = { ...this.bkPlace }
      for (const id of wrong) delete next[id]
      this.bkPlace = next
    }
    this.changed()
  }

  // terminal
  private initTurn(p: LessonStep) {
    const turn = p.terminal?.turns[this.termTurn]
    this.termOrder = turn ? shuffleAway(turn.options.map((o) => o.cmd), this.rng) : []
    this.termWrong = []; this.termLast = null
  }
  /** Richtiger Befehl: in den Verlauf, nächster Turn (Fehler zählen neu); nach dem letzten gelöst */
  private termAdvance(p: LessonStep) {
    const n = p.terminal?.turns.length ?? 0
    this.termTurn += 1; this.fails = 0; this.revealed = false
    if (this.termTurn >= n) { this.solved = true; this.termWrong = []; this.termLast = null; this.termOrder = [] }
    else this.initTurn(p)
  }
  /** Befehl antippen = ausführen. Falsch: Ausgabe mit ✗ und why, Befehl ausgegraut */
  runCommand(p: LessonStep, cmd: string) {
    const turn = p.terminal?.turns[this.termTurn]
    if (this.solved || !turn || this.termWrong.includes(cmd)) return
    const o = turn.options.find((x) => x.cmd === cmd)
    if (!o) return
    if (o.ok) this.termAdvance(p)
    else { this.fail(); this.termWrong = [...this.termWrong, cmd]; this.termLast = cmd }
    this.changed()
  }

  // packet
  /** Frage beantwortet (oder Lösung gezeigt): Feld markieren, nächste Frage; nach der letzten gelöst */
  private pkAdvance(p: LessonStep, revealed: boolean) {
    const asks = p.packet?.asks ?? []
    const ask = asks[this.pkAsk]
    if (!ask) return
    this.pkRight = [...this.pkRight.filter((x) => x !== ask.answer), ask.answer]
    this.pkLast = { ask: this.pkAsk, revealed }
    this.pkWrong = null; this.fails = 0; this.revealed = revealed
    this.pkAsk += 1
    if (this.pkAsk >= asks.length) this.solved = true
  }
  /** Feld antippen: beantwortet die aktuelle Frage; nach dem Lösen zeigt es die Notiz des Felds */
  tapField(p: LessonStep, id: string) {
    if (!p.packet || !p.packet.fields.some((f) => f.id === id)) return
    if (this.solved) { this.pkInfo = this.pkInfo === id ? null : id; this.changed(); return }
    const ask = p.packet.asks[this.pkAsk]
    if (!ask) return
    if (id === ask.answer) this.pkAdvance(p, false)
    else { this.fail(); this.pkWrong = id; this.pkLast = null }
    this.changed()
  }

  // sim
  /** Regler auf Stellung `idx`; bleibt auch nach dem Lösen bedienbar */
  setSim(p: LessonStep, idx: number) {
    if (!p.sim) return
    const n = Math.max(0, Math.min(p.sim.control.values.length - 1, Math.round(idx)))
    if (n === this.simIdx) return
    this.simIdx = n; this.simWrong = false
    this.changed()
  }
  nudgeSim(p: LessonStep, dir: 1 | -1) { this.setSim(p, this.simIdx + dir) }
  /** Option wählen (Frage mit `options`) */
  chooseSim(p: LessonStep, option: string) {
    if (this.solved || !p.sim?.ask.options?.includes(option)) return
    this.simChoice = option; this.simWrong = false
    this.changed()
  }
  canCheckSim(p: LessonStep): boolean { return p.sim?.ask.pick !== undefined || this.simChoice !== null }
  /** Prüfen; ohne Änderung zählt ein erneutes Prüfen nicht als weiterer Versuch */
  checkSim(p: LessonStep) {
    if (this.solved || !p.sim || this.simWrong || !this.canCheckSim(p)) return
    if (simRight(p.sim, this.simIdx, this.simChoice)) this.solved = true
    else { this.fail(); this.simWrong = true }
    this.changed()
  }

  doubleN() { this.dn = this.dn * 2 + 1; this.presses += 1; this.lastOpDouble = true; this.changed() }
  jumpMillion() { this.dn = (1 << 20) - 1; this.presses += 1; this.lastOpDouble = false; this.changed() }

  get exploreReady(): boolean {
    const c = this.current
    switch (c?.t) {
      case 'cardSearch': return this.found
      case 'doubling': return this.presses > 0
      case 'topology': return this.topologyExplored(c.p) && (!c.p.ask || this.askPick !== null)
      case 'sort': return this.sortSolved
      case 'match': return this.matchSolved
      case 'subnet': return c.p.subnetAsk ? this.subnetSolved : this.subnetMoved
      case 'trace': return this.traceDone(c.p)
      case 'stepper': return this.stepperDone(c.p)
      case 'fill': case 'bugline': case 'gitgraph': case 'sequence': case 'estimate':
      case 'buckets': case 'terminal': case 'packet': case 'sim':
        return this.solved
      default: return true
    }
  }

  // MARK: Abschluss

  private finish() {
    if (this.finished) return
    this.finished = true
    const E = this.engine
    if (this.kind === 'showcase') return   // Rundgang verändert den Lernstand nicht
    if (this.kind === 'placement') {
      const C = E.C
      const cp = C.placement[this.section] ?? []
      const res = (C.sections[this.section]?.lessons ?? []).map((_, l) => {
        const idx = cp.map((q, i) => (q.lesson === l ? i : -1)).filter((i) => i >= 0)
        const okN = idx.filter((i) => this.cpResults[i] === true).length
        return idx.length === 0 ? 'new' : okN === idx.length ? 'known' : okN > 0 ? 'partial' : 'new'
      })
      this.placeRes = res
      E.state.place = res
      // bekannte Lektionen: ihre Atome steigen auf Stufe 3 ein
      res.forEach((r, l) => { if (r === 'known') E.lessonAtoms(this.section, l).forEach((a) => E.enterKnown(a)) })
      E.save()
      return
    }
    if (this.kind === 'lesson') {
      this.xp += 10; E.addXP(10)
      E.completeLesson(this.section, this.lessonIndex)
    }
    this.streakResult = E.countStreak()
  }
}
