// Scheduler, Regeln und Navigation. Port von Kernel/Model/Engine.swift.
// Hält AppState und das Event-Log; der Lernstand pro Atom (`mem`) wird aus den Ereignissen berechnet.

import { Content, Sec, type LearningPath } from './content'
import { brandTint, pathTint, type Tint } from './palette'
import {
  KEYS, daysBetween, freshState, load, loadPrefs, makeBackup, newEvent, type AppState, type Backup, type DevicePrefs, type KV,
  type ReviewEvent,
} from './store'
import { SessionModel, type SessionKind } from './session'

export type Tab = 'today' | 'courses' | 'memory' | 'settings'
export type Route = { kind: 'path'; id: string } | { kind: 'section'; id: string }
export type NodeState = 'done' | 'known' | 'current' | 'locked'

/** Lernstand eines Atoms, berechnet aus den Ereignissen. R = 0.9^(t/S). */
export interface MemState { s: number; last: number; reps: number; lapses: number }

/** Erledigte Aufgabe des Tages, speist den Git-Graphen. */
export interface LogItem { k: 'review' | 'lesson'; atom?: string; ok?: boolean; sec?: string; i?: number }

export interface TodayTask {
  kind: 'review' | 'lesson'
  atom?: string
  sec?: string
  i?: number
  ok?: boolean
  done: boolean
  locked: boolean
  note?: string
}

export interface TodayBranch { path: LearningPath; tasks: TodayTask[]; open: number; done: boolean }

/** Hinweis „Für heute hast du genug Neues“ vor einer neuen Lektion */
export interface BudgetHint { sec: string; i: number; n: number; due: number }

export type StreakResult = 'pending' | 'already' | 'counted'

const task = (t: Partial<TodayTask> & Pick<TodayTask, 'kind'>): TodayTask => ({ done: false, locked: false, ...t })

export class Engine {
  static readonly goal = 30

  C: Content
  state: AppState
  events: ReviewEvent[] = []
  mem: Record<string, MemState> = {}
  enabledAddons: Set<string>
  /** Pro Gerät: Tagesbudget für neue Atome und Demo-Modus */
  prefs: DevicePrefs
  /** „Jetzt“ – wird beim Aktivieren der Seite aktualisiert */
  now: Date

  // Navigation
  tab: Tab = 'today'
  coursesPath: Route[] = []
  session: SessionModel | null = null
  /** Offener Budget-Hinweis vor einer Lektion */
  hint: BudgetHint | null = null

  private listeners = new Set<() => void>()
  private pathsCache: { key: string; value: LearningPath[] } | null = null

  constructor(content: Content, private kv: KV, private clock: () => Date = () => new Date()) {
    this.C = content
    this.now = clock()
    this.state = freshState(this.now)
    this.enabledAddons = new Set()
    this.prefs = loadPrefs(kv)
    this.reload()
  }

  // MARK: Beobachten

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }
  /** Ansichten neu zeichnen */
  emit() { for (const fn of this.listeners) fn() }

  // MARK: Laden und Speichern

  /** Lädt Zustand und Ereignisse neu, etwa nach einer Änderung in einem anderen Tab. */
  reload() {
    const s = load(this.kv, this.now)
    if (s.state) this.state = s.state
    else { this.state = freshState(this.now); this.saveState() }
    this.events = s.events
    this.enabledAddons = new Set(s.addons)
    this.prefs = loadPrefs(this.kv)
    this.pathsCache = null
    this.replay()
  }

  /** Seite wieder sichtbar: Uhr nachziehen und neu einlesen */
  activate() {
    this.now = this.clock()
    this.reload()
    this.emit()
  }

  private saveState() { this.kv.setItem(KEYS.state, JSON.stringify(this.state)) }
  private saveEvents() { this.kv.setItem(KEYS.events, JSON.stringify(this.events)) }
  save() { this.saveState(); this.emit() }

  /** Spielt alle Ereignisse in Reihenfolge ab und berechnet daraus den Lernstand. */
  replay() {
    const m: Record<string, MemState> = {}
    const sorted = this.events
      .map((e, idx) => ({ e, idx, t: Date.parse(e.at) }))
      .sort((a, b) => a.e.day - b.e.day || a.t - b.t || a.idx - b.idx)
    for (const { e } of sorted) {
      if (!this.C.atoms[e.atomId]) continue
      const x = m[e.atomId]
      switch (e.kind) {
        case 'seed':
          m[e.atomId] = { s: e.seedS, last: e.day, reps: e.seedReps, lapses: e.seedLapses }
          break
        case 'known':
          if (!x) m[e.atomId] = { s: 7, last: e.day, reps: 1, lapses: 0 }
          break
        case 'grade':
          if (x) {
            x.s = e.ok ? x.s * 2.5 : Math.max(1, x.s * 0.3)
            x.last = e.day; x.reps += 1
            if (!e.ok) x.lapses += 1
          } else {
            m[e.atomId] = { s: e.ok ? (e.boost ? 5 : 2) : 1, last: e.day, reps: 1, lapses: e.ok ? 0 : 1 }
          }
          break
        case 'lesson':
          break
      }
    }
    this.mem = m
  }

  private append(e: ReviewEvent) {
    this.events.push(e)
    this.replay()
    this.saveEvents()
    this.emit()
  }

  // MARK: Add-ons (pro Gerät eingeschaltet)

  setAddon(id: string, on: boolean) {
    if (on) this.enabledAddons.add(id); else this.enabledAddons.delete(id)
    this.kv.setItem(KEYS.addons, JSON.stringify([...this.enabledAddons]))
    this.pathsCache = null
    this.emit()
  }

  /** Lernpfade, wie der Nutzer sie sieht: mit den Abschnitten eingeschalteter Add-ons */
  get paths(): LearningPath[] {
    const key = [...this.enabledAddons].sort().join(',')
    if (this.pathsCache?.key !== key) this.pathsCache = { key, value: this.C.pathsWithAddons(this.enabledAddons) }
    return this.pathsCache.value
  }
  path(id: string): LearningPath | undefined { return this.paths.find((p) => p.id === id) }

  /** Farbe eines Abschnitts: Marke des Add-ons, sonst Farbe des Lernpfads */
  colorOf(sid: string, path?: LearningPath): Tint {
    const b = this.C.addonOf(sid)?.brand
    if (b) return brandTint(b)
    return pathTint((path ?? this.homePathFor(sid)).color)
  }
  /** Farbe einer Session: Lektionen tragen die Farbe ihres Abschnitts, Wiederholungen die Pfadfarbe ihres ersten Atoms. */
  colorOfSession(S: SessionModel): Tint {
    const first = S.steps[0]
    if (S.kind === 'review' && first?.t === 'q') {
      const sid = this.C.atoms[first.atom]?.topic
      if (sid !== undefined) return pathTint(this.homePathFor(sid).color)
    }
    return this.colorOf(S.section)
  }
  pathsOf(sid: string): LearningPath[] {
    return this.C.pathsOf(sid).map((p) => this.path(p.id)).filter((p): p is LearningPath => p !== undefined)
  }

  // MARK: Tag

  get day(): number { return daysBetween(new Date(this.state.startDate), this.now) + this.state.dayOffset }

  advanceDay() { this.state.dayOffset += 1; this.save() }

  reset() {
    this.session = null
    this.hint = null
    this.kv.removeItem(KEYS.events)
    this.kv.removeItem(KEYS.state)
    this.coursesPath = []
    this.now = this.clock()
    this.reload()
    this.emit()
  }

  // MARK: Scheduler  R = 0.9^(t/S), fällig ab t ≥ round(S)

  R(id: string): number | undefined {
    const m = this.mem[id]
    if (!m) return undefined
    return Math.pow(0.9, Math.max(0, this.day - m.last) / m.s)
  }
  /** Swift `rounded()`: kaufmännisch, .5 weg von null */
  static ivl(m: MemState): number { return Math.max(1, Math.round(m.s)) }
  /** Sechs sichtbare Stufen: 1 T, 3 T, 1 Wo, 3 Wo, 2 Mon, 6 Mon */
  static stage(m: MemState): number {
    const d = Engine.ivl(m)
    return d <= 1 ? 1 : d <= 3 ? 2 : d <= 7 ? 3 : d <= 21 ? 4 : d <= 60 ? 5 : 6
  }
  isDue(id: string): boolean {
    const m = this.mem[id]
    return m ? this.day - m.last >= Engine.ivl(m) : false
  }
  dueAtoms(): string[] {
    const due = this.C.atomOrder.filter((a) => this.isDue(a))
    return due.map((a, i) => ({ a, i, r: this.R(a) ?? 0 })).sort((x, y) => x.r - y.r || x.i - y.i).map((x) => x.a)
  }
  dueIn(id: string): number {
    const m = this.mem[id]
    return m ? m.last + Engine.ivl(m) - this.day : 0
  }

  /** Bewertet den ersten Versuch. Gibt das neue Intervall in Tagen zurück. */
  grade(id: string, ok: boolean, boost: boolean, variant: number, review: boolean): number {
    const e = newEvent('grade', this.day, id, this.clock())
    e.ok = ok; e.boost = boost; e.variant = variant; e.review = review
    e.variantId = this.C.atoms[id]?.qs[variant]?.id ?? ''
    this.append(e)
    const m = this.mem[id]
    return m ? Engine.ivl(m) : 1
  }
  variantFor(id: string): number {
    const m = this.mem[id], a = this.C.atoms[id]
    if (!m || !a || a.qs.length === 0) return 0
    return m.reps % a.qs.length
  }
  /** Einstufung „bekannt“: Atome steigen auf Stufe 3 ein (fällig in einer Woche). */
  enterKnown(id: string) {
    if (this.mem[id]) return
    this.append(newEvent('known', this.day, id, this.clock()))
  }
  completeLesson(section: string, index: number) {
    const e = newEvent('lesson', this.day, '', this.clock())
    e.section = section; e.lesson = index
    this.append(e)
  }

  // MARK: Streak, XP, Log

  get shownStreak(): number { return this.state.lastStreakDay >= this.day - 1 ? this.state.streak : 0 }

  /** Der Streak zählt nur, wenn alle fälligen Wiederholungen erledigt sind. */
  countStreak(): StreakResult {
    if (this.dueAtoms().length > 0) return 'pending'
    const day = this.day
    if (this.state.lastStreakDay === day) return 'already'
    this.state.streak = this.state.lastStreakDay === day - 1 ? this.state.streak + 1 : 1
    this.state.lastStreakDay = day
    if (!this.state.streakHistory.includes(day)) this.state.streakHistory.push(day)
    this.save()
    return 'counted'
  }

  get xpToday(): number { return this.state.xpDayDay === this.day ? this.state.xpDayValue : 0 }
  addXP(n: number) {
    this.state.xp += n
    this.state.xpDayValue = this.xpToday + n
    this.state.xpDayDay = this.day
    this.save()
  }

  /** Was heute erledigt wurde, abgeleitet aus dem Event-Log. */
  get todayLog(): LogItem[] {
    const day = this.day
    return this.events
      .map((e, idx) => ({ e, idx, t: Date.parse(e.at) }))
      .filter((x) => x.e.day === day)
      .sort((a, b) => a.t - b.t || a.idx - b.idx)
      .flatMap(({ e }): LogItem[] => {
        if (e.kind === 'grade' && e.review && this.C.atoms[e.atomId]) return [{ k: 'review', atom: e.atomId, ok: e.ok }]
        if (e.kind === 'lesson' && this.C.sections[e.section]?.lessons[e.lesson] !== undefined && e.lesson >= 0) {
          return [{ k: 'lesson', sec: e.section, i: e.lesson }]
        }
        return []
      })
  }

  // MARK: Abschnitte

  placeCount(k: string): number { return this.state.place?.filter((x) => x === k).length ?? 0 }

  topicR(topic: string): number | undefined {
    const rs = this.C.atomsOf(topic).map((a) => this.R(a)).filter((r): r is number => r !== undefined)
    return rs.length === 0 ? undefined : rs.reduce((a, b) => a + b, 0) / rs.length
  }

  /** Atome, die eine Lektion abfragt (aus ihren quiz-Schritten). */
  lessonAtoms(sid: string, i: number): string[] {
    return (this.C.sections[sid]?.lessons[i]?.steps ?? []).filter((s) => s.type === 'quiz').flatMap((s) => s.atoms ?? [])
  }
  /** Erledigt, wenn sie abgeschlossen wurde oder alle ihre Atome schon im Gedächtnis sind. */
  lessonLearned(sid: string, i: number): boolean {
    if (this.events.some((e) => e.kind === 'lesson' && e.section === sid && e.lesson === i)) return true
    const a = this.lessonAtoms(sid, i)
    return a.length > 0 && a.every((x) => this.mem[x] !== undefined)
  }
  /** Einstufung gilt für den Abschnitt mit Kurs-Einstufung. */
  placeResult(sid: string, i: number): string | undefined {
    return this.C.placement[sid] !== undefined ? this.state.place?.[i] : undefined
  }
  // MARK: Tagesbudget für neue Atome (statt „eine Lektion pro Tag“)

  setBudget(n: number) { this.prefs = { ...this.prefs, budget: n }; this.savePrefs() }
  setDemo(on: boolean) { this.prefs = { ...this.prefs, demo: on }; this.savePrefs() }
  private savePrefs() { this.kv.setItem(KEYS.prefs, JSON.stringify(this.prefs)); this.emit() }

  /** Neu heute: verschiedene Atome, deren erstes `grade`-Ereignis auf heute fällt. `known` und `seed` zählen nicht. */
  get newToday(): number {
    // Neu ist ein Atom nur, wenn sein allererstes Ereignis eine Bewertung von heute ist.
    // Eingestufte (known) oder vorbelegte (seed) Atome werden bei ihrer ersten Bewertung nicht neu.
    const first = new Map<string, { day: number; at: string; kind: string }>()
    for (const e of this.events) {
      if (e.kind === 'lesson' || !this.C.atoms[e.atomId]) continue
      const f = first.get(e.atomId)
      if (!f || e.day < f.day || (e.day === f.day && e.at < f.at)) first.set(e.atomId, { day: e.day, at: e.at, kind: e.kind })
    }
    let n = 0
    for (const f of first.values()) if (f.kind === 'grade' && f.day === this.day) n++
    return n
  }
  /** Atome der Abfragen einer Lektion, die noch keinen Lernstand haben */
  newAtomsOf(sid: string, i: number): string[] {
    return [...new Set(this.lessonAtoms(sid, i))].filter((a) => this.mem[a] === undefined)
  }
  /** Hinweis statt Sperre: nur für ungelernte Lektionen, nie im Demo-Modus, nie vor dem ersten neuen Atom des Tages. */
  budgetHint(sid: string, i: number): BudgetHint | null {
    if (this.prefs.demo || this.lessonLearned(sid, i)) return null
    const n = this.newToday
    if (n === 0 || n + this.newAtomsOf(sid, i).length <= this.prefs.budget) return null
    return { sec: sid, i, n, due: this.dueAtoms().length }
  }
  /** Lektion über die Oberfläche starten: bei überschrittenem Budget erst den Hinweis zeigen. */
  requestLesson(sid: string, lesson?: number) {
    const i = lesson ?? this.lessonIndexFor(sid)
    const h = i === undefined ? null : this.budgetHint(sid, i)
    if (h) { this.hint = h; this.emit(); return }
    this.startSection('lesson', sid, lesson)
  }
  /** Hinweis: „Trotzdem weiter“, „Wiederholen“ oder „Später“ */
  resolveHint(choice: 'go' | 'review' | 'later') {
    const h = this.hint
    this.hint = null
    if (h && choice === 'go') this.startSection('lesson', h.sec, h.i)
    else if (h && choice === 'review' && h.due > 0) this.startSession('review')
    else this.emit()
  }
  /** Welche Lektion startSession ohne Angabe nehmen würde */
  private lessonIndexFor(sid: string): number | undefined {
    const s = this.C.sections[sid]
    if (!s) return undefined
    const next = this.nextLesson(sid)
    return next !== undefined && Sec.isPlayable(s, next) ? next : Sec.firstPlayable(s)
  }
  /** Nächste offene Lektion eines Abschnitts. */
  nextLesson(sid: string): number | undefined {
    const s = this.C.sections[sid]
    if (!s) return undefined
    const i = s.lessons.findIndex((_, j) => !this.lessonLearned(sid, j) && this.placeResult(sid, j) !== 'known')
    return i < 0 ? undefined : i
  }

  /** Zustand der Lektionen eines Abschnitts. */
  nodeStates(id: string): NodeState[] {
    const s = this.C.section(id), n = s.lessons.length
    if (this.state.courses[id] === 'done') return Array<NodeState>(n).fill('done')
    if (this.state.courses[id] === undefined && s.lessons.every((l) => l.steps === undefined)) return Array<NodeState>(n).fill('locked')
    const next = this.nextLesson(id)
    return s.lessons.map((_, i) =>
      this.lessonLearned(id, i) ? 'done' : this.placeResult(id, i) === 'known' ? 'known' : i === next ? 'current' : 'locked')
  }

  homePathFor(sid: string): LearningPath {
    const P = this.path(this.state.path) ?? this.paths[0]!
    if (P.sections.includes(sid)) return P
    const first = this.C.pathsOf(sid)[0]
    return (first && this.path(first.id)) ?? P
  }

  /** Laufende Abschnitte (für die Links auf „Heute“). */
  get activeSections(): string[] { return this.C.sectionOrder.filter((s) => this.state.courses[s] === 'active') }

  toggleWatch(id: string) {
    if (this.state.watch.includes(id)) this.state.watch = this.state.watch.filter((x) => x !== id)
    else this.state.watch.push(id)
    this.save()
  }

  setHomePath(id: string) { this.state.path = id; this.save() }

  toggleLang(id: string): boolean {
    const has = this.state.langs.includes(id)
    if (has && this.state.langs.length === 1) return false
    if (has) this.state.langs = this.state.langs.filter((x) => x !== id)
    else {
      this.state.langs = this.C.langs.map((l) => l.id).filter((x) => x === id || this.state.langs.includes(x))
      this.state.codeTab = id
    }
    this.save()
    return true
  }
  setCodeTab(id: string) { this.state.codeTab = id; this.save() }

  // MARK: Heute als Git-Graph: ein Branch pro Lernpfad

  todayPlan(): TodayBranch[] {
    const log = this.todayLog, due = this.dueAtoms(), C = this.C
    const branches: TodayBranch[] = []
    for (const P of this.paths) {
      const done: TodayTask[] = [], open: TodayTask[] = [], locked: TodayTask[] = []
      for (const x of log) {
        if (x.k === 'review' && x.atom !== undefined && C.pathOfAtom(x.atom) === P.id) {
          done.push(task({ kind: 'review', atom: x.atom, ok: x.ok, done: true }))
        }
        if (x.k === 'lesson' && x.sec !== undefined && C.pathsOf(x.sec)[0]?.id === P.id) {
          done.push(task({ kind: 'lesson', sec: x.sec, i: x.i, ok: true, done: true }))
        }
      }
      for (const a of due) if (C.pathOfAtom(a) === P.id) open.push(task({ kind: 'review', atom: a }))
      // nächste Lektion aktiver Abschnitte, immer startbar; über dem Tagesbudget mit Notiz (der Start zeigt den Hinweis)
      for (const sid of P.sections) {
        if (this.state.courses[sid] !== 'active' || C.pathsOf(sid)[0]?.id !== P.id) continue
        const i = this.nextLesson(sid)
        if (i === undefined) continue
        if (Sec.isPlayable(C.section(sid), i)) {
          open.push(task({ kind: 'lesson', sec: sid, i, ...(this.budgetHint(sid, i) ? { note: 'tagesbudget erreicht' } : {}) }))
        }
        else locked.push(task({ kind: 'lesson', sec: sid, i, locked: true, note: 'im prototyp noch nicht gebaut' }))
      }
      if (done.length || open.length) {
        branches.push({ path: P, tasks: [...done, ...open, ...locked], open: open.length, done: open.length === 0 })
      }
    }
    return branches
  }

  get nextDueIn(): number | undefined {
    const v = Object.keys(this.mem).map((id) => this.dueIn(id))
    return v.length ? Math.min(...v) : undefined
  }

  // MARK: Sessions

  startSection(kind: SessionKind, section = 'bigo', lesson?: number) {
    if (this.state.courses[section] === undefined) { this.state.courses[section] = 'active'; this.saveState() }
    this.startSession(kind, { topic: section, lesson })
  }

  /** Lektion: `topic` ist der Abschnitt, ohne `lesson` die nächste spielbare (sonst Lektion 01 zum Üben). */
  startSession(kind: SessionKind, o: { topic?: string; pathId?: string; lesson?: number } = {}) {
    let lessonIndex = 0
    if (kind === 'lesson') {
      const sid = o.topic ?? 'bigo'
      const s = this.C.sections[sid]
      const next = this.nextLesson(sid)
      const nextPlayable = next !== undefined && s && Sec.isPlayable(s, next) ? next : undefined
      lessonIndex = o.lesson ?? nextPlayable ?? (s ? Sec.firstPlayable(s) : undefined) ?? 0
      if (!s || !Sec.isPlayable(s, lessonIndex)) { this.emit(); return }
    }
    this.hint = null
    this.session = new SessionModel(this, kind, kind === 'lesson' ? (o.topic ?? 'bigo') : o.topic, o.pathId, lessonIndex)
    this.emit()
  }
  /** Demo-Modus: Rundgang durch die Schritttypen (`type` = ein Typ, sonst alle) */
  startShowcase(type?: string) {
    this.hint = null
    this.session = new SessionModel(this, 'showcase', type, undefined, 0)
    this.emit()
  }
  endSession() { this.session = null; this.emit() }

  // MARK: Navigation

  setTab(t: Tab) { this.tab = t; this.emit() }
  setCoursesPath(p: Route[]) { this.coursesPath = p; this.emit() }

  // MARK: Sicherung

  backup(app: string): Backup { return makeBackup(this.state, this.events, [...this.enabledAddons], app, this.clock()) }

  /** Ersetzt den Lernstand durch eine Sicherung. */
  restore(b: { state: AppState; events: ReviewEvent[]; addons: string[] }) {
    this.session = null
    this.coursesPath = []
    this.kv.setItem(KEYS.state, JSON.stringify(b.state))
    this.kv.setItem(KEYS.events, JSON.stringify(b.events))
    this.kv.setItem(KEYS.addons, JSON.stringify(b.addons))
    this.now = this.clock()
    this.reload()
    this.emit()
  }
}

