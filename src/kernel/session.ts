// Eine laufende Session: Lektion, Wiederholung oder Kurs-Einstufung. Port von Kernel/Model/SessionModel.swift.
// Lektionen kommen als Schrittliste aus dem Inhaltspaket.

import { Q, type Content, type LessonStep, type Question } from './content'
import type { Engine, StreakResult } from './engine'

export type SessionKind = 'lesson' | 'review' | 'placement'

export type Step =
  | { t: 'check'; q: Question }          // Einstufungsfrage am Anfang der Lektion
  | { t: 'offer' }                       // Angebot aus der Kurs-Einstufung
  | { t: 'cardSearch'; p: LessonStep }   // Karten suchen, gemischt oder sortiert
  | { t: 'doubling'; p: LessonStep }     // Verdopplungs-Test
  | { t: 'name'; p: LessonStep }         // Benennen
  | { t: 'topology'; p: LessonStep }     // Netzplan erkunden, optional Gerät antippen
  | { t: 'predict'; q: Question }        // Vorhersage, wird nicht geplant
  | { t: 'q'; atom: string; v: number; review: boolean; retry: boolean }
  | { t: 'cp'; i: number }               // Kurs-Einstufung, Frage i

export const isExploreOrPredict = (s: Step) =>
  s.t === 'cardSearch' || s.t === 'doubling' || s.t === 'name' || s.t === 'predict' || s.t === 'topology'
export const isCheck = (s: Step) => s.t === 'check'

export type Rng = () => number

export class SessionModel {
  /** Abschnitt und Lektion (bei `lesson`), Abschnitt der Einstufung (bei `placement`) */
  readonly section: string
  steps: Step[] = []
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
    this.section = topic ?? 'bigo'
    this.goalBefore = engine.xpToday
    const C = (this.content = engine.C)
    switch (kind) {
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
      // Einstufungsfrage in fester Reihenfolge, sonst gemischt
      const idx = q.choices.map((_, i) => i)
      this.perm = isCheck(st) ? idx : this.shuffled(idx)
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
    if (st.t === 'q') {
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

  doubleN() { this.dn = this.dn * 2 + 1; this.presses += 1; this.lastOpDouble = true; this.changed() }
  jumpMillion() { this.dn = (1 << 20) - 1; this.presses += 1; this.lastOpDouble = false; this.changed() }

  get exploreReady(): boolean {
    const c = this.current
    switch (c?.t) {
      case 'cardSearch': return this.found
      case 'doubling': return this.presses > 0
      case 'topology': return this.topologyExplored(c.p) && (!c.p.ask || this.askPick !== null)
      default: return true
    }
  }

  // MARK: Abschluss

  private finish() {
    if (this.finished) return
    this.finished = true
    const E = this.engine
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
