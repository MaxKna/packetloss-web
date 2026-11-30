import { describe, expect, it } from 'vitest'
import { Q } from '../src/kernel/content'
import { SessionModel } from '../src/kernel/session'
import { basic, compose, engine, source } from './fixtures'

const answer = (S: SessionModel, right: boolean) => {
  const q = S.question(S.current!)!
  const a = Q.answerIndex(q)!
  S.select(right ? a : (a + 1) % q.choices.length)
  S.check()
}
const finishCards = (S: SessionModel) => {
  for (let i = 0; i < S.cards.length && !S.found; i++) S.flipUnsorted(i)
}

describe('Lektion', () => {
  it('baut Schritte aus dem Paket und schließt mit XP und Lektions-Ereignis ab', async () => {
    const { E } = engine(await compose([source(basic())]))
    E.startSection('lesson', 'a')
    const S = E.session!
    expect(S.steps.map((s) => s.t)).toEqual(['cardSearch', 'q'])
    expect(S.cards).toHaveLength(8)
    expect(S.cards).toContain(37)
    expect(S.exploreReady).toBe(false)
    finishCards(S)
    expect(S.exploreReady).toBe(true)
    S.next()
    answer(S, true)
    expect(S.lastGraded).toBe(2)
    S.next()
    expect(S.finished).toBe(true)
    expect(S.xp).toBe(20)
    expect(E.state.xp).toBe(20)
    expect(E.lessonLearned('a', 0)).toBe(true)
    expect(S.streakResult).toBe('counted')
    expect(E.state.courses.a).toBe('active')
  })

  it('nur der erste Versuch zählt, falsche kommen in anderer Variante wieder', async () => {
    const { E } = engine(await compose([source(basic())]))
    E.startSection('lesson', 'a')
    const S = E.session!
    finishCards(S); S.next()
    const first = S.current!
    expect(first).toMatchObject({ t: 'q', atom: 'a1', v: 0, retry: false })
    answer(S, false)
    expect(S.steps).toHaveLength(3)
    expect(S.steps[2]).toMatchObject({ t: 'q', atom: 'a1', v: 1, retry: true })
    S.next()
    answer(S, true)
    expect(S.lastGraded).toBeNull()       // zweiter Versuch wird nicht bewertet
    expect(E.events.filter((e) => e.kind === 'grade')).toHaveLength(1)
    expect(E.mem.a1).toMatchObject({ s: 1, lapses: 1 })
    expect(S.first).toEqual({ a1: false })
    expect(S.xp).toBe(0)
    S.next()
    expect(S.finished).toBe(true)
    expect(S.xp).toBe(10) // nur der Abschluss
  })

  it('wieder falsch: noch eine Runde, Variante läuft weiter', async () => {
    const { E } = engine(await compose([source(basic())]))
    E.startSection('lesson', 'a')
    const S = E.session!
    finishCards(S); S.next()
    answer(S, false); S.next()
    answer(S, false)
    expect(S.steps.slice(1).map((s) => (s.t === 'q' ? s.v : -1))).toEqual([0, 1, 0])
  })

  it('Einstufungsfrage richtig → Überspringen: Entdecken entfällt, boost startet bei S=5 (ab Fortgeschritten)', async () => {
    const spec = basic(); spec.checkFirst = ['a']
    spec.sections = spec.sections.map((x) => (x.id === 'a' ? { ...x, level: 'Fortgeschritten' } : x))
    const { E } = engine(await compose([source(spec)]))
    E.startSection('lesson', 'a')
    const S = E.session!
    expect(S.steps.map((s) => s.t)).toEqual(['check', 'cardSearch', 'q'])
    expect([...S.perm].sort()).toEqual([0, 1]) // gemischt wie jede Frage, Antwort folgt der Mischung
    expect(S.canSkip).toBe(true)
    answer(S, true)
    expect(S.ok).toBe(true)
    S.skipExplore()
    expect(S.steps.map((s) => s.t)).toEqual(['check', 'q'])
    expect(S.current!.t).toBe('q')
    answer(S, true)
    expect(E.mem.a1!.s).toBe(5)
    expect(S.lastGraded).toBe(5)
  })

  it('Basic: kein Überspringen nach richtiger Einstufungsfrage, alle Schritte laufen', async () => {
    const spec = basic(); spec.checkFirst = ['a']
    const { E } = engine(await compose([source(spec)]))
    E.startSection('lesson', 'a')
    const S = E.session!
    expect(E.C.section('a').level).toBe('Basic')
    expect(S.canSkip).toBe(false)
    answer(S, true)
    expect(S.ok).toBe(true)
    S.skipExplore()                       // ohne Wirkung
    expect(S.i).toBe(0)
    expect(S.boost).toBe(false)
    expect(S.steps.map((s) => s.t)).toEqual(['check', 'cardSearch', 'q'])
    S.next()
    expect(S.current!.t).toBe('cardSearch')
    finishCards(S); S.next()
    answer(S, true)
    expect(E.mem.a1!.s).toBe(2)           // kein Boost
  })

  it('„Weiß ich nicht“ wird nicht bewertet', async () => {
    const spec = basic(); spec.checkFirst = ['a']
    const { E } = engine(await compose([source(spec)]))
    E.startSection('lesson', 'a')
    const S = E.session!
    S.unknown()
    expect(S.checked).toBe(true)
    expect(S.ok).toBe(false)
    expect(E.events).toHaveLength(0)
  })

  it('keine Tagessperre: die nächste Lektion startet am selben Tag, nur Lektionen ohne Inhalt nicht', async () => {
    const { E } = engine(await compose([source(basic())]))
    E.completeLesson('a', 0)
    E.startSession('lesson', { topic: 'a', lesson: 1 })
    expect(E.session).not.toBeNull()
    E.endSession()
    E.startSession('lesson', { topic: 'a', lesson: 5 })
    expect(E.session).toBeNull()
  })
})

describe('Wiederholung', () => {
  it('fragt fällige Atome als Wiederholung ab', async () => {
    const { E } = engine(await compose([source(basic())]))
    E.grade('a1', true, false, 0, false)
    E.grade('b1', false, false, 0, false)
    E.advanceDay(); E.advanceDay()
    E.startSession('review', { pathId: 'algo' })
    const S = E.session!
    expect(S.steps.map((s) => (s.t === 'q' ? [s.atom, s.v, s.review] : null))).toEqual([['b1', 1, true], ['a1', 1, true]]) // niedrigstes R zuerst
    answer(S, true); S.next(); answer(S, true); S.next()
    expect(S.finished).toBe(true)
    expect(E.todayLog.map((x) => x.atom)).toEqual(['b1', 'a1'])
    expect(S.streakResult).toBe('counted')
  })

  it('leere Wiederholung endet sofort', async () => {
    const { E } = engine(await compose([source(basic())]))
    E.startSession('review')
    expect(E.session!.finished).toBe(true)
    expect(E.session!.atEnd).toBe(true)
  })
})

describe('Kurs-Einstufung', () => {
  it('known/partial/new je Lektion, bekannte Atome steigen auf Stufe 3 ein', async () => {
    const spec = basic(); spec.placement = { a: [{ lesson: 0 }, { lesson: 0 }, { lesson: 1 }] }
    const { E } = engine(await compose([source(spec)]))
    E.startSection('placement', 'a')
    const S = E.session!
    expect(S.steps).toHaveLength(3)
    S.select(Q.answerIndex(S.question(S.current!)!)!); S.cpAnswer(false)
    S.select(Q.answerIndex(S.question(S.current!)!)!); S.cpAnswer(false)
    S.cpAnswer(true)
    expect(S.placeRes).toEqual(['known', 'new'])
    expect(E.state.place).toEqual(['known', 'new'])
    expect(E.mem.a1).toMatchObject({ s: 7 })
    expect(E.mem.a2).toBeUndefined()
    // Lektion 1 bietet bei „known“ das Überspringen an
    E.endSession()
    E.startSession('lesson', { topic: 'a', lesson: 0 })
    expect(E.session!.steps[0]).toBeDefined()
  })
})

describe('Angebot aus der Kurs-Einstufung', () => {
  const offerSession = async (level?: string) => {
    const spec = basic(); spec.checkFirst = ['a']; spec.placement = { a: [{ lesson: 0 }] }
    if (level) spec.sections = spec.sections.map((x) => (x.id === 'a' ? { ...x, level } : x))
    const { E } = engine(await compose([source(spec)]))
    E.startSection('placement', 'a')
    const P = E.session!
    P.select(Q.answerIndex(P.question(P.current!)!)!); P.cpAnswer(false)
    expect(E.state.place?.[0]).toBe('known')
    E.endSession()
    E.startSession('lesson', { topic: 'a', lesson: 0 })
    const S = E.session!
    expect(S.steps.map((s) => s.t)).toEqual(['offer', 'cardSearch', 'q'])
    return { E, S }
  }

  it('Basic: nur Weiter, alle Schritte laufen', async () => {
    const { S } = await offerSession()
    expect(S.canSkip).toBe(false)
    S.skipExplore()
    expect(S.current!.t).toBe('offer')
    S.next()
    expect(S.current!.t).toBe('cardSearch')
  })

  it('Fortgeschritten: zu den Abfragen springen wie bisher', async () => {
    const { S } = await offerSession('Fortgeschritten')
    expect(S.canSkip).toBe(true)
    S.skipExplore()
    expect(S.current!.t).toBe('q')
    expect(S.boost).toBe(true)
  })
})

describe('Spiele', () => {
  it('sortiert halbieren', async () => {
    const spec = basic()
    const files = source(spec) as Record<string, any>
    files['core/a.json'].lessons[0].steps[0] = { type: 'explore.cardSearch', count: 15, sorted: true }
    const { E } = engine(await compose([files]))
    E.startSection('lesson', 'a')
    const S = E.session!
    expect(S.cards).toEqual([...S.cards].sort((a, b) => a - b))
    expect(S.maxTries).toBe(4)
    let n = 0
    while (!S.found) { S.flipSorted(Math.floor((S.lo + S.hi) / 2)); n++ }
    expect(n).toBeLessThanOrEqual(4)
  })

  it('Netzplan: erst erkunden, dann Frage', async () => {
    const files = source(basic()) as Record<string, any>
    files['core/a.json'].lessons[0].steps[0] = {
      type: 'topology',
      nodes: [{ id: 'r', kind: 'router', label: 'R', x: 0.5, y: 0.1, info: 'i' }, { id: 's', kind: 'switch', label: 'S', x: 0.5, y: 0.9, info: 'j' }, { id: 'p', kind: 'pc', label: 'P', x: 0, y: 0 }],
      ask: { prompt: '?', answer: 'r' },
    }
    const { E } = engine(await compose([files]))
    E.startSection('lesson', 'a')
    const S = E.session!, p = (S.current as { p: any }).p
    S.tapNode('r', p)
    expect(S.topologyExplored(p)).toBe(false)
    S.startAsk(p)
    expect(S.askStarted).toBe(false)
    S.tapNode('s', p)
    S.startAsk(p)
    expect(S.askStarted).toBe(true)
    expect(S.exploreReady).toBe(false)
    S.tapNode('s', p); S.tapNode('r', p)
    expect(S.askPick).toBe('s') // nur der erste Tipp zählt
    expect(S.focusNode).toBe('r')
    expect(S.exploreReady).toBe(true)
  })
})

describe('Rundgang (Demo-Modus)', () => {
  it('zeigt je Schritttyp ein Beispiel und lässt den Lernstand unverändert', async () => {
    const spec = basic(); spec.checkFirst = ['a']
    const { E } = engine(await compose([source(spec)]))
    E.startShowcase()
    const S = E.session!
    expect(S.kind).toBe('showcase')
    expect(S.steps.map((s) => s.t)).toEqual(['check', 'cardSearch', 'q'])
    expect(S.showcase.map((x) => x.type)).toEqual(['check', 'explore.cardSearch', 'quiz'])
    expect(S.canSkip).toBe(false)
    answer(S, true); S.next()
    finishCards(S); S.next()
    answer(S, false)
    expect(S.steps.length).toBe(3)          // falsch: keine Wiederholung im Rundgang
    S.next()
    expect(S.atEnd).toBe(true)
    expect(E.mem).toEqual({})
    expect(E.xpToday).toBe(0)
  })

  it('startet mit einem einzelnen Schritttyp', async () => {
    const { E } = engine(await compose([source(basic())]))
    E.startShowcase('explore.cardSearch')
    expect(E.session!.steps.map((s) => s.t)).toEqual(['cardSearch'])
  })
})
