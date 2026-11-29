import { describe, expect, it } from 'vitest'
import { Engine } from '../src/kernel/engine'
import { KEYS, newEvent, parseBackup } from '../src/kernel/store'
import { basic, compose, engine, source } from './fixtures'

const C0 = () => compose([source(basic())])

describe('Startzustand', () => {
  it('beginnt ohne Beispieldaten bei 0', async () => {
    const { E } = engine(await C0())
    expect(E.state.xp).toBe(0)
    expect(E.state.streak).toBe(0)
    expect(E.state.streakHistory).toEqual([])
    expect(E.state.courses).toEqual({})
    expect(E.events).toEqual([])
    expect(E.mem).toEqual({})
    expect(E.day).toBe(0)
    expect(E.todayPlan()).toEqual([])
  })
})

describe('Replay und Scheduler', () => {
  it('neue Atome: richtig S=2, mit boost S=5, falsch S=1', async () => {
    const { E } = engine(await C0())
    E.grade('a1', true, false, 0, false)
    E.grade('a2', true, true, 0, false)
    E.grade('b1', false, false, 0, false)
    expect(E.mem.a1).toEqual({ s: 2, last: 0, reps: 1, lapses: 0 })
    expect(E.mem.a2!.s).toBe(5)
    expect(E.mem.b1).toEqual({ s: 1, last: 0, reps: 1, lapses: 1 })
  })

  it('richtig ×2,5, falsch ×0,3 mindestens 1', async () => {
    const { E } = engine(await C0())
    E.grade('a1', true, true, 0, false) // 5
    E.advanceDay()
    expect(E.grade('a1', true, false, 1, false)).toBe(13) // 12,5 → 13
    expect(E.mem.a1!.s).toBeCloseTo(12.5)
    E.grade('a1', false, false, 0, false)
    expect(E.mem.a1!.s).toBeCloseTo(3.75)
    E.grade('a1', false, false, 0, false)
    expect(E.mem.a1!.s).toBeCloseTo(1.125)
    E.grade('a1', false, false, 0, false)
    expect(E.mem.a1!.s).toBe(1)
    expect(E.mem.a1!.lapses).toBe(3)
    expect(E.mem.a1!.reps).toBe(5)
    expect(E.mem.a1!.last).toBe(1)
  })

  it('spielt nach Tag und Zeit sortiert ab und ignoriert unbekannte Atome', async () => {
    const { E, kv } = engine(await C0())
    const late = newEvent('grade', 3, 'a1', new Date(2026, 0, 1)); late.ok = false
    const early = newEvent('grade', 1, 'a1', new Date(2026, 0, 5)); early.ok = true
    const ghost = newEvent('grade', 0, 'weg')
    kv.setItem(KEYS.events, JSON.stringify([late, early, ghost]))
    E.reload()
    // erst richtig (S=2) an Tag 1, dann falsch an Tag 3
    expect(E.mem.a1).toEqual({ s: 1, last: 3, reps: 2, lapses: 1 })
    expect(E.mem.weg).toBeUndefined()
  })

  it('Einstufung „bekannt“ startet mit S=7 (Stufe 3) und überschreibt nichts', async () => {
    const { E } = engine(await C0())
    E.enterKnown('a1')
    expect(E.mem.a1).toEqual({ s: 7, last: 0, reps: 1, lapses: 0 })
    expect(Engine.stage(E.mem.a1!)).toBe(3)
    E.grade('a2', true, false, 0, false)
    E.enterKnown('a2')
    expect(E.mem.a2!.s).toBe(2)
    expect(E.events.filter((e) => e.kind === 'known')).toHaveLength(1)
  })

  it('R = 0,9^(t/S), fällig ab t ≥ round(S)', async () => {
    const { E } = engine(await C0())
    E.grade('a1', true, false, 0, false) // S=2
    expect(E.R('a1')).toBe(1)
    expect(E.isDue('a1')).toBe(false)
    expect(E.dueIn('a1')).toBe(2)
    E.advanceDay()
    expect(E.R('a1')).toBeCloseTo(Math.pow(0.9, 0.5))
    expect(E.isDue('a1')).toBe(false)
    E.advanceDay()
    expect(E.isDue('a1')).toBe(true)
    expect(E.dueIn('a1')).toBe(0)
    expect(E.R('b1')).toBeUndefined()
    expect(E.isDue('b1')).toBe(false)
  })

  it('sortiert fällige Atome nach R aufsteigend', async () => {
    const { E } = engine(await C0())
    E.grade('a1', true, true, 0, false) // S=5
    E.grade('a2', false, false, 0, false) // S=1
    for (let i = 0; i < 6; i++) E.advanceDay()
    expect(E.dueAtoms()).toEqual(['a2', 'a1'])
  })

  it('Stufen 1 bis 6', () => {
    const st = (s: number) => Engine.stage({ s, last: 0, reps: 1, lapses: 0 })
    expect([1, 1.4, 2, 3, 3.4, 5, 7, 8, 21, 22, 60, 61, 500].map(st)).toEqual([1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6])
    expect(Engine.ivl({ s: 0.2, last: 0, reps: 0, lapses: 0 })).toBe(1)
    expect(Engine.ivl({ s: 2.5, last: 0, reps: 0, lapses: 0 })).toBe(3)
  })

  it('variantFor: Wiederholungen modulo Variantenzahl', async () => {
    const { E } = engine(await C0())
    expect(E.variantFor('a1')).toBe(0)
    E.grade('a1', true, false, 0, false)
    expect(E.variantFor('a1')).toBe(1)
    E.grade('a1', true, false, 1, false)
    expect(E.variantFor('a1')).toBe(0)
    // Varianten-ID wird mitgeschrieben
    expect(E.events.map((e) => e.variantId)).toEqual(['a', 'b'])
  })
})

describe('Tage', () => {
  it('zählt Kalendertage seit dem Start plus Vorspulen', async () => {
    const { E, setNow } = engine(await C0(), new Date(2026, 2, 28, 23, 30))
    setNow(new Date(2026, 2, 30, 0, 10)) // über die Zeitumstellung
    E.activate()
    expect(E.day).toBe(2)
    E.advanceDay()
    expect(E.day).toBe(3)
  })
})

describe('Lektionen', () => {
  it('eine Lektion pro Tag: nach dem ersten Abschluss ist die nächste bis morgen gesperrt', async () => {
    const { E } = engine(await C0())
    expect(E.nextLesson('a')).toBe(0)
    expect(E.lockedToday('a', 0)).toBe(false)
    E.completeLesson('a', 0)
    expect(E.lessonLearned('a', 0)).toBe(true)
    expect(E.nextLesson('a')).toBe(1)
    expect(E.lockedToday('a', 1)).toBe(true)
    // Üben einer gelernten Lektion bleibt möglich
    expect(E.lockedToday('a', 0)).toBe(false)
    // Nochmal üben am selben Tag zählt nicht als neuer erster Abschluss
    E.advanceDay()
    E.completeLesson('a', 0)
    expect(E.lockedToday('a', 1)).toBe(false)
  })

  it('Lektion gilt als gelernt, wenn alle ihre Atome im Gedächtnis sind', async () => {
    const { E } = engine(await C0())
    E.grade('a2', false, false, 0, false)
    expect(E.lessonLearned('a', 1)).toBe(true)
    expect(E.nextLesson('a')).toBe(0)
  })

  it('nodeStates', async () => {
    const { E } = engine(await C0())
    E.state.courses.a = 'active'
    expect(E.nodeStates('a')).toEqual(['current', 'locked'])
    E.completeLesson('a', 0)
    expect(E.nodeStates('a')).toEqual(['done', 'current'])
    E.state.courses.a = 'done'
    expect(E.nodeStates('a')).toEqual(['done', 'done'])
  })

  it('Einstufung „known“ überspringt Lektionen', async () => {
    const spec = basic(); spec.placement = { a: [{ lesson: 0 }, { lesson: 1 }] }
    const { E } = engine(await compose([source(spec)]))
    E.state.place = ['known', 'new']
    expect(E.placeResult('a', 0)).toBe('known')
    expect(E.placeResult('b', 0)).toBeUndefined() // b hat keine Einstufung
    expect(E.nextLesson('a')).toBe(1)
    expect(E.nodeStates('a')).toEqual(['known', 'current'])
  })
})

describe('Streak und XP', () => {
  it('zählt nur ohne fällige Wiederholungen, einmal pro Tag, fortlaufend', async () => {
    const { E } = engine(await C0())
    expect(E.countStreak()).toBe('counted')
    expect(E.state.streak).toBe(1)
    expect(E.countStreak()).toBe('already')
    E.advanceDay()
    expect(E.shownStreak).toBe(1)
    expect(E.countStreak()).toBe('counted')
    expect(E.state.streak).toBe(2)
    E.grade('a1', false, false, 0, false) // S=1, morgen fällig
    E.advanceDay()
    expect(E.countStreak()).toBe('pending')
    E.advanceDay()
    expect(E.shownStreak).toBe(0)
    E.grade('a1', true, false, 1, false)
    expect(E.countStreak()).toBe('counted')
    expect(E.state.streak).toBe(1)
    expect(E.state.streakHistory).toEqual([0, 1, 3])
  })

  it('XP pro Tag', async () => {
    const { E } = engine(await C0())
    E.addXP(10); E.addXP(10)
    expect(E.xpToday).toBe(20)
    E.advanceDay()
    expect(E.xpToday).toBe(0)
    E.addXP(10)
    expect(E.xpToday).toBe(10)
    expect(E.state.xp).toBe(30)
  })
})

describe('Heute', () => {
  it('Branch pro Pfad mit erledigten, offenen und gesperrten Aufgaben', async () => {
    const two = source({ id: 'two', paths: [{ id: 'web', sections: ['w'] }], sections: [{ id: 'w' }], atoms: { w: ['w1', 'w2'] } })
    const { E } = engine(await compose([source(basic()), two]))
    E.startSection('lesson', 'a')
    expect(E.session).not.toBeNull()
    E.endSession()
    let plan = E.todayPlan()
    expect(plan).toHaveLength(1)
    expect(plan[0]!.tasks.map((t) => [t.kind, t.sec, t.i, t.done, t.locked])).toEqual([['lesson', 'a', 0, false, false]])
    E.completeLesson('a', 0)
    E.grade('w1', false, false, 0, false)
    E.advanceDay()
    E.grade('w1', true, false, 1, true) // Wiederholung
    plan = E.todayPlan()
    expect(plan.map((b) => b.path.id)).toEqual(['algo', 'web'])
    expect(plan[0]!.open).toBe(1) // Lektion 2 von a ist heute frei
    expect(plan[1]!.done).toBe(true)
    expect(plan[1]!.tasks[0]).toMatchObject({ kind: 'review', atom: 'w1', ok: true, done: true })
    E.completeLesson('a', 1)
    E.state.courses.b = 'active'
    plan = E.todayPlan()
    const algo = plan[0]!
    expect(algo.tasks.filter((t) => t.done)).toHaveLength(1)
    expect(algo.tasks.find((t) => t.sec === 'b')).toMatchObject({ locked: false })
  })

  it('gesperrte Lektion „ab morgen frei“', async () => {
    const { E } = engine(await C0())
    E.state.courses.a = 'active'
    E.completeLesson('a', 0)
    const t = E.todayPlan()[0]!.tasks
    expect(t.map((x) => [x.done, x.locked, x.note])).toEqual([[true, false, undefined], [false, true, 'ab morgen frei']])
  })
})

describe('Speichern', () => {
  it('Event-Log wird nur angehängt und überlebt einen Neustart', async () => {
    const C = await C0()
    const { E, kv } = engine(C)
    E.grade('a1', true, false, 0, false)
    E.addXP(10)
    const E2 = new Engine(C, kv, () => new Date(2026, 10, 2, 12))
    expect(E2.events).toHaveLength(1)
    expect(E2.state.xp).toBe(10)
    expect(E2.mem.a1!.s).toBe(2)
  })

  it('Zurücksetzen startet sauber bei 0 und behält Add-ons', async () => {
    const { E } = engine(await C0())
    E.grade('a1', true, false, 0, false); E.addXP(10); E.setAddon('x', true)
    E.reset()
    expect(E.events).toEqual([])
    expect(E.state.xp).toBe(0)
    expect([...E.enabledAddons]).toEqual(['x'])
  })

  it('Sicherung: Export und Import', async () => {
    const C = await C0()
    const { E } = engine(C)
    E.grade('a1', true, false, 0, false); E.advanceDay(); E.setAddon('ad', true)
    const text = JSON.stringify(E.backup('0.4.0'))
    const { E: F } = engine(C)
    F.restore(parseBackup(text))
    expect(F.events).toEqual(E.events)
    expect(F.state).toEqual(E.state)
    expect([...F.enabledAddons]).toEqual(['ad'])
    expect(() => parseBackup('{"format":"x"}')).toThrow(/keine Packet-Loss-Sicherung/)
    expect(() => parseBackup('kaputt')).toThrow(/kein JSON/)
  })
})
