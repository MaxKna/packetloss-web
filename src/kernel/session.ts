// Eine laufende Session: Lektion, Wiederholung oder Kurs-Einstufung. Port von Kernel/Model/SessionModel.swift.
// Lektionen kommen als Schrittliste aus dem Inhaltspaket.

import { Q, type Content, type LessonStep, type Question } from './content'
import type { Engine, StreakResult } from './engine'
import { matchMarks, playable, shuffleAway, sortMarks, subnetRange } from './steps'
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
            case 'sort': case 'match': case 'subnet': case 'trace': if (playable(st)) step = { t: st.type, p: st }; break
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
  | { t: 'predict'; q: Question }        // Vorhersage, wird nicht geplant
  | { t: 'q'; atom: string; v: number; review: boolean; retry: boolean }
  | { t: 'cp'; i: number }               // Kurs-Einstufung, Frage i

const EXPLORE = new Set<Step['t']>(['cardSearch', 'doubling', 'name', 'predict', 'topology', 'sort', 'match', 'subnet', 'trace'])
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
