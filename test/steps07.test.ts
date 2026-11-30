// Schritte ab 0.7.0: fill, bugline, stepper, gitgraph, sequence, estimate (Lesen, Prüfung, Sitzungslogik, Lösung zeigen)
import { describe, expect, it } from 'vitest'
import { DecodeError, decodePack, type EstimateSpec, type GitGraph, type LessonStep } from '../src/kernel/content'
import { isExploreOrPredict, SHOWCASE } from '../src/kernel/session'
import {
  estFromPos, estInWindow, estNudge, estSnap, estStart, estVerdict, fillIds, fillParts, gitLayout, graphValid, playable,
  roundSig, seqFirstWrong, seqSlots, SOLUTION_AFTER,
} from '../src/kernel/steps'
import { basic, compose, engine, source } from './fixtures'

const FILL = {
  type: 'fill', title: 'Abbruch', lead: 'Setz ein.', lang: 'py',
  code: 'def fak(n):\n    if n {{a}} 1:\n        return 1\n    return n * fak({{b}})',
  blanks: [{ id: 'a', answer: '<=', hint: 'Auch fak(0) soll enden.' }, { id: 'b', answer: 'n - 1' }],
  tiles: ['<=', '>=', 'n - 1', 'n + 1', 'n'],
  explain: 'Ohne Abbruch endlos.',
}
const BUG = {
  type: 'bugline', title: 'Fehler', lead: 'Tipp an.', lang: 'py',
  code: 'summe = 0\nfor i in range(1, len(werte)):\n    summe += werte[i]\nprint(summe)',
  answer: 2, notes: { 1: 'Mit 0 anfangen ist richtig.' }, fix: 'for i in range(len(werte)):', explain: 'werte[0] fehlt.',
}
const STEPPER = {
  type: 'stepper', title: 'Summe', lead: 'Geh durch.', lang: 'py',
  code: 'summe = 0\nfor x in [3, 5, 2]:\n    summe += x',
  vars: ['x', 'summe'],
  frames: [
    { line: 1, values: { x: '–', summe: '0' }, text: 'Start.' },
    { line: 3, values: { x: '3', summe: '3' } },
    { line: 3, values: { x: '5', summe: '8' }, ask: { var: 'summe', options: ['5', '8', '15'], answer: '8' } },
    { line: 3, values: { x: '2', summe: '10' }, ask: { var: 'summe', options: ['2', '10', '12'], answer: '10', why: '8 + 2 = 10' } },
  ],
  explain: 'Zwischenergebnis.',
}
const g = (commits: unknown[], refs: Record<string, string>, head: string) => ({ commits, refs, head })
const A = { id: 'A', lane: 'main' }, B = { id: 'B', lane: 'main', parents: ['A'] }, C = { id: 'C', lane: 'feature', parents: ['A'], msg: 'Login' }
const GIT = {
  type: 'gitgraph', title: 'Merge', lead: 'Du mergst.',
  before: g([A, B, C], { main: 'B', feature: 'C' }, 'main'),
  commands: ['git merge feature'],
  options: [
    { id: 'o1', graph: g([A, B, C, { id: 'M', lane: 'main', parents: ['B', 'C'] }], { main: 'M', feature: 'C' }, 'main') },
    { id: 'o2', graph: g([A, B, { id: "C'", lane: 'feature', parents: ['B'] }], { main: 'B', feature: "C'" }, 'feature'), why: 'Rebase.' },
  ],
  answer: 'o1', explain: 'Zwei Eltern.',
}
const GIT_RUN = { ...GIT, options: undefined, answer: undefined, after: GIT.options[0]!.graph }
const SEQ = {
  type: 'sequence', title: 'TLS', lead: 'Leg sie.',
  actors: [{ id: 'c', label: 'Browser' }, { id: 's', label: 'Server' }],
  messages: [
    { id: 'm1', from: 'c', to: 's', text: 'ClientHello' }, { id: 'm2', from: 's', to: 'c', text: 'ServerHello' },
    { id: 'm3', from: 's', to: 'c', text: 'Finished S' }, { id: 'm4', from: 'c', to: 's', text: 'Finished C' },
  ],
  fixed: ['m1'], explain: 'Handshake.',
}
const EST = {
  type: 'estimate', title: 'Halbieren', lead: 'Binäre Suche.', prompt: 'Wie viele Vergleiche?',
  min: 1, max: 1000000, scale: 'log', unit: 'Vergleiche', answer: 20, tolerance: { factor: 1.5 }, explain: '2^20.',
}

const pack = (steps: unknown[]) => ({ section: 'a', version: 1, atoms: [], lessons: [{ index: 0, steps }] })
const one = (st: unknown): LessonStep => decodePack(pack([st]), 'a.json').lessons![0]!.steps[0]!

async function lesson(steps: unknown[], level = 'Basic') {
  const spec = basic()
  spec.sections[0]!.level = level
  const files = source(spec) as Record<string, any>
  files['core/a.json'].lessons[0].steps = [...steps, { type: 'quiz', atoms: ['a1'] }]
  const { E } = engine(await compose([files]))
  E.startSection('lesson', 'a')
  return { E, S: E.session! }
}
const p = (S: { current?: unknown }) => (S.current as { p: LessonStep }).p
const est = (o: Partial<EstimateSpec>): EstimateSpec => ({ ...(EST as unknown as EstimateSpec), ...o })

describe('Lesen', () => {
  it('liest alle sechs Typen in eigene Felder', () => {
    const [f, b, s, gg, q, e] = decodePack(pack([FILL, BUG, STEPPER, GIT, SEQ, EST]), 'a.json').lessons![0]!.steps
    expect(f!.fill!.blanks[1]).toEqual({ id: 'b', answer: 'n - 1' })
    expect(f!.lang).toBe('py')
    expect(b!.bugline).toMatchObject({ answer: 2, notes: { 1: 'Mit 0 anfangen ist richtig.' }, fix: BUG.fix })
    expect(s!.stepper!.frames[3]!.ask).toEqual(STEPPER.frames[3]!.ask)
    expect(gg!.gitgraph!.before.commits[0]!.parents).toEqual([])
    expect(gg!.gitgraph!.options![1]!.why).toBe('Rebase.')
    expect(q!.sequence!.fixed).toEqual(['m1'])
    expect(e!.estimate).toMatchObject({ min: 1, max: 1000000, scale: 'log', answer: 20, tolerance: { factor: 1.5 } })
    // allgemeine Felder bleiben leer, etwa min/max als Ganzzahl
    expect(e!.min).toBeUndefined()
    expect(one({ ...EST, min: 0.5, scale: 'lin', answer: 2.5, tolerance: { abs: 0.25 }, decimals: 2 }).estimate!.min).toBe(0.5)
    expect(one({ ...SEQ, fixed: undefined }).sequence!.fixed).toEqual([])
    expect(one({ ...EST, scale: undefined }).estimate!.scale).toBe('lin')
  })
  it('lehnt kaputte Felder ab wie andere Pflichtfelder', () => {
    expect(() => one({ ...FILL, blanks: [{ id: 'a' }] })).toThrow(DecodeError)
    expect(() => one({ ...BUG, answer: '2' })).toThrow(DecodeError)
    expect(() => one({ ...STEPPER, frames: [{ line: 1 }] })).toThrow(DecodeError)
    expect(() => one({ ...GIT, before: { commits: [] } })).toThrow(DecodeError)
    expect(() => one({ ...SEQ, actors: [{ id: 'c' }] })).toThrow(DecodeError)
    expect(() => one({ ...EST, scale: 'exp' })).toThrow(DecodeError)
    expect(() => one({ ...EST, tolerance: undefined })).toThrow(DecodeError)
  })
  it('braucht App 0.7.0, wenn das Manifest es verlangt', async () => {
    const spec = { ...basic(), minApp: '0.7.0' }
    await expect(compose([source(spec)], '0.6.0')).rejects.toThrow()
    expect((await compose([source(spec)], '0.7.0')).paths).toHaveLength(1)
  })
})

describe('playable: was die App nicht darstellen kann, überspringt sie', () => {
  const cases: [string, Record<string, unknown>][] = [
    ['fill: Lücke ohne Eintrag in blanks', { ...FILL, blanks: [FILL.blanks[0]] }],
    ['fill: blanks mit unbekannter id', { ...FILL, blanks: [...FILL.blanks, { id: 'c', answer: 'n' }] }],
    ['fill: Lücke doppelt im Code', { ...FILL, code: '{{a}} {{a}} {{b}}' }],
    ['fill: Antwort nicht unter den Kacheln', { ...FILL, tiles: ['<=', '>=', 'n'] }],
    ['fill: Kacheln doppelt', { ...FILL, tiles: ['<=', '<=', 'n - 1'] }],
    ['fill: keine Lücke', { ...FILL, code: 'x = 1', blanks: [] }],
    ['bugline: Zeile außerhalb', { ...BUG, answer: 5 }],
    ['bugline: Zeile 0', { ...BUG, answer: 0 }],
    ['bugline: nur eine Zeile', { ...BUG, code: 'x = 1', answer: 1 }],
    ['stepper: Wert fehlt', { ...STEPPER, frames: [{ line: 1, values: { x: '1' } }] }],
    ['stepper: Zeile fehlt trotz Code', { ...STEPPER, frames: [{ values: { x: '1', summe: '2' } }] }],
    ['stepper: Zeile außerhalb', { ...STEPPER, frames: [{ line: 4, values: { x: '1', summe: '2' } }] }],
    ['stepper: Antwort nicht der Wert', { ...STEPPER, frames: [{ line: 1, values: { x: '1', summe: '2' }, ask: { var: 'summe', options: ['1', '3'], answer: '3' } }] }],
    ['stepper: Antwort nicht unter den Optionen', { ...STEPPER, frames: [{ line: 1, values: { x: '1', summe: '2' }, ask: { var: 'summe', options: ['1', '3'], answer: '2' } }] }],
    ['stepper: unbekannte Variable', { ...STEPPER, frames: [{ line: 1, values: { x: '1', summe: '2' }, ask: { var: 'y', options: ['1', '2'], answer: '2' } }] }],
    ['gitgraph: Elter erst später', { ...GIT, before: g([B, A], { main: 'B' }, 'main') }],
    ['gitgraph: Ref auf Unbekanntes', { ...GIT, before: g([A], { main: 'Z' }, 'main') }],
    ['gitgraph: HEAD unbekannt', { ...GIT, before: g([A], { main: 'A' }, 'dev') }],
    ['gitgraph: Antwort keine Option', { ...GIT, answer: 'o9' }],
    ['gitgraph: ohne Optionen und ohne after', { ...GIT, options: undefined, answer: undefined }],
    ['gitgraph: ohne Befehl', { ...GIT, commands: [] }],
    ['sequence: unbekannter Akteur', { ...SEQ, messages: [...SEQ.messages, { id: 'm5', from: 'c', to: 'x', text: 'x' }] }],
    ['sequence: an sich selbst', { ...SEQ, messages: [...SEQ.messages, { id: 'm5', from: 'c', to: 'c', text: 'x' }] }],
    ['sequence: alles fest', { ...SEQ, fixed: ['m1', 'm2', 'm3', 'm4'] }],
    ['sequence: fest und unbekannt', { ...SEQ, fixed: ['m9'] }],
    ['estimate: Antwort nicht zwischen min und max', { ...EST, answer: 1 }],
    ['estimate: log mit min 0', { ...EST, min: 0 }],
    ['estimate: beide Toleranzen', { ...EST, tolerance: { factor: 1.5, abs: 2 } }],
    ['estimate: Faktor 1', { ...EST, tolerance: { factor: 1 } }],
    ['estimate: Antwort auf dem Raster nicht erreichbar', { ...EST, scale: 'lin', min: 0, max: 100, step: 10, answer: 25, tolerance: { abs: 2 } }],
  ]
  for (const [name, step] of cases) {
    it(name, async () => {
      expect(playable(one(step))).toBe(false)
      const { S } = await lesson([step])
      expect(S.steps.map((s) => s.t)).toEqual(['q'])
    })
  }
  it('gültige Schritte bleiben, auch gitgraph zum Ausführen und stepper ohne Code', async () => {
    const noCode = { ...STEPPER, code: undefined, frames: STEPPER.frames.map(({ line: _, ...f }) => f) }
    for (const st of [FILL, BUG, STEPPER, GIT, GIT_RUN, SEQ, EST, noCode]) expect(playable(one(st)), st.type).toBe(true)
    const { S } = await lesson([FILL, BUG, STEPPER, GIT, SEQ, EST])
    expect(S.steps.map((s) => s.t)).toEqual(['fill', 'bugline', 'stepper', 'gitgraph', 'sequence', 'estimate', 'q'])
  })
})

describe('Gemeinsam', () => {
  it('zählen zu Entdecken: ab Fortgeschritten fallen sie beim Überspringen weg', async () => {
    const check = { type: 'check', question: { type: 'choice', prompt: '?', options: [{ id: 'a', text: 'a', correct: true }, { id: 'b', text: 'b' }] } }
    const { S } = await lesson([check, FILL, BUG, STEPPER, GIT, SEQ, EST], 'Fortgeschritten')
    expect(S.steps.slice(1, 7).every(isExploreOrPredict)).toBe(true)
    S.select(0); S.check(); S.skipExplore()
    expect(S.steps.map((s) => s.t)).toEqual(['check', 'q'])
  })
  it('stehen im Rundgang vor der Abfrage', () => {
    const types = SHOWCASE.map((x) => x.type)
    const at = types.indexOf('fill')
    expect(types.slice(at, at + 6)).toEqual(['fill', 'bugline', 'stepper', 'gitgraph', 'sequence', 'estimate'])
    expect(types[types.length - 1]).toBe('quiz')
    expect(SHOWCASE.find((x) => x.type === 'gitgraph')!.label).toBe('Git-Graph')
  })
  it('„Lösung zeigen“ erst nach 2 Fehlversuchen, setzt die Lösung ein und macht bereit, ohne Bewertung', async () => {
    expect(SOLUTION_AFTER).toBe(2)
    const { E, S } = await lesson([BUG])
    S.selectLine(1); S.checkLine(p(S))
    expect(S.canReveal).toBe(false)
    S.reveal()
    expect(S.solved).toBe(false)
    S.selectLine(3); S.checkLine(p(S))
    expect(S.fails).toBe(2)
    expect(S.canReveal).toBe(true)
    S.reveal()
    expect(S.solved && S.revealed && S.exploreReady).toBe(true)
    expect(S.bugSel).toBe(2)
    expect(S.canReveal).toBe(false)
    S.next()
    expect(E.state.xp).toBe(0)
    expect(Object.keys(S.first)).toEqual([])
  })
  it('Fehlversuche zählen je Schritt neu', async () => {
    const { S } = await lesson([BUG, BUG])
    S.selectLine(1); S.checkLine(p(S)); S.selectLine(3); S.checkLine(p(S))
    S.reveal(); S.next()
    expect(S.fails).toBe(0)
    expect(S.solved).toBe(false)
    expect(S.canReveal).toBe(false)
  })
})

describe('fill', () => {
  it('zerlegt Code in Text und Lücken', () => {
    expect(fillIds(FILL.code)).toEqual(['a', 'b'])
    expect(fillParts('    if n {{a}} 1:')).toEqual([{ text: '    if n ' }, { blank: 'a' }, { text: ' 1:' }])
    expect(fillParts('{{x1}}')).toEqual([{ blank: 'x1' }])
  })
  it('Kachel füllt die gewählte Lücke, Auswahl springt weiter, Antippen wählt und leert', async () => {
    const { S } = await lesson([FILL])
    const P = p(S)
    expect(S.fillSel).toBe('a')
    expect(S.fillComplete).toBe(false)
    S.tapTile(P, '>=')
    expect(S.fillVals).toEqual({ a: '>=', b: null })
    expect(S.fillSel).toBe('b')
    S.tapTile(P, '>=') // Kacheln sind mehrfach verwendbar
    expect(S.fillVals.b).toBe('>=')
    expect(S.fillSel).toBeNull()
    S.tapBlank('b'); expect(S.fillSel).toBe('b'); expect(S.fillVals.b).toBe('>=')
    S.tapBlank('b'); expect(S.fillVals.b).toBeNull()
    S.tapTile(P, 'n - 1')
    expect(S.fillComplete).toBe(true)
  })
  it('Prüfen: richtige bleiben, falsche werden geleert, Hinweis über die Marken', async () => {
    const { S } = await lesson([FILL])
    const P = p(S)
    S.tapTile(P, '>='); S.tapTile(P, 'n - 1')
    S.checkFill(P)
    expect(S.solved).toBe(false)
    expect(S.fillMarks).toEqual({ a: false, b: true })
    expect(S.fillVals).toEqual({ a: null, b: 'n - 1' })
    expect(S.fillSel).toBe('a')
    S.tapBlank('b'); expect(S.fillVals.b).toBe('n - 1') // richtige bleiben stehen
    S.tapTile(P, '<=')
    S.checkFill(P)
    expect(S.solved).toBe(true)
    expect(S.exploreReady).toBe(true)
  })
  it('Prüfen erst, wenn alle Lücken gefüllt sind', async () => {
    const { S } = await lesson([FILL])
    S.tapTile(p(S), '<=')
    S.checkFill(p(S))
    expect(S.fillMarks).toBeNull()
    expect(S.fails).toBe(0)
  })
  it('Lösung zeigen füllt alle Lücken', async () => {
    const { S } = await lesson([FILL])
    const P = p(S)
    for (let i = 0; i < 2; i++) { S.tapTile(P, 'n'); S.tapTile(P, 'n'); S.checkFill(P) }
    S.reveal()
    expect(S.fillVals).toEqual({ a: '<=', b: 'n - 1' })
    expect(S.exploreReady).toBe(true)
  })
})

describe('bugline', () => {
  it('falsche Zeile: markiert, Auswahl aufgehoben; richtige löst', async () => {
    const { S } = await lesson([BUG])
    const P = p(S)
    S.checkLine(P) // ohne Auswahl nichts
    expect(S.fails).toBe(0)
    S.selectLine(1); S.selectLine(1)
    expect(S.bugSel).toBeNull()
    S.selectLine(1); S.checkLine(P)
    expect(S.bugWrong).toEqual([1]); expect(S.bugSel).toBeNull(); expect(S.solved).toBe(false)
    S.moveLine(P, 1); S.moveLine(P, 1)
    expect(S.bugSel).toBe(2)
    S.checkLine(P)
    expect(S.solved).toBe(true)
  })
})

describe('stepper', () => {
  it('Fragen halten an, falsche Wahl zählt, Zurückblättern zeigt Beantwortetes', async () => {
    const { S } = await lesson([STEPPER])
    const P = p(S)
    expect(S.stepperAsking).toBe(false)
    S.goFrame(P, -1); expect(S.frame).toBe(0)
    S.goFrame(P, 1); S.goFrame(P, 1)
    expect(S.frame).toBe(2)
    expect(S.stepperAsking).toBe(true)
    S.goFrame(P, 1); expect(S.frame).toBe(2) // erst den Wert wählen
    S.pickValue(P, '15')
    expect(S.frameWrong).toEqual(['15'])
    S.pickValue(P, '15'); expect(S.fails).toBe(1) // dieselbe falsche zählt nicht doppelt
    S.pickValue(P, '8')
    expect(S.stepperAsking).toBe(false)
    S.goFrame(P, -1); S.goFrame(P, 1)
    expect(S.frameAnswered.has(2)).toBe(true)
    expect(S.stepperAsking).toBe(false)
    S.goFrame(P, 1)
    expect(S.exploreReady).toBe(false) // letzter Frame fragt noch
    S.pickValue(P, '10')
    expect(S.exploreReady).toBe(true)
  })
  it('Lösung zeigen nach 2 Fehlern im selben Frame setzt nur diesen Wert', async () => {
    const { S } = await lesson([STEPPER])
    const P = p(S)
    S.goFrame(P, 1); S.goFrame(P, 1)
    S.pickValue(P, '5')
    S.goFrame(P, -1); S.goFrame(P, 1) // Frame verlassen setzt die Zählung zurück
    expect(S.fails).toBe(0)
    S.pickValue(P, '15')
    expect(S.canReveal).toBe(false)
    S.pickValue(P, '5')
    expect(S.canReveal).toBe(true)
    S.reveal()
    expect(S.frameAnswered.has(2)).toBe(true)
    expect(S.solved).toBe(false)
    expect(S.exploreReady).toBe(false)
    S.goFrame(P, 1)
    expect(S.frame).toBe(3)
    expect(S.canReveal).toBe(false)
  })
})

describe('gitgraph', () => {
  it('Layout: Spuren in Reihenfolge des ersten Auftretens, x = Position, Kanten und Etiketten', () => {
    const G = GIT.options[0]!.graph as unknown as GitGraph
    const L = gitLayout({ ...G, commits: G.commits.map((c) => ({ ...c, parents: c.parents ?? [] })) })
    expect(L.lanes).toEqual(['main', 'feature'])
    expect(L.pos).toEqual({ A: { x: 0, y: 0 }, B: { x: 1, y: 0 }, C: { x: 2, y: 1 }, M: { x: 3, y: 0 } })
    expect(L.edges).toEqual([{ from: 'A', to: 'B' }, { from: 'A', to: 'C' }, { from: 'B', to: 'M' }, { from: 'C', to: 'M' }])
    expect(L.refsAt).toEqual({ M: ['main'], C: ['feature'] })
    expect(L.headAt).toBe('M'); expect(L.detached).toBe(false)
    const first = gitLayout({ commits: [{ id: 'X', lane: 'dev', parents: [] }, { id: 'Y', lane: 'main', parents: ['X'] }], refs: {}, head: 'Y' })
    expect(first.lanes).toEqual(['dev', 'main'])
    expect(first.detached).toBe(true); expect(first.headAt).toBe('Y')
  })
  it('Graph gültig nur mit Eltern vorher, Referenzen und HEAD vorhanden', () => {
    const c = (id: string, parents: string[] = []) => ({ id, lane: 'main', parents })
    expect(graphValid({ commits: [c('A'), c('B', ['A'])], refs: { main: 'B' }, head: 'main' })).toBe(true)
    expect(graphValid({ commits: [c('A'), c('B', ['A'])], refs: {}, head: 'A' })).toBe(true)
    expect(graphValid({ commits: [c('B', ['A']), c('A')], refs: {}, head: 'A' })).toBe(false)
    expect(graphValid({ commits: [c('A'), c('A')], refs: {}, head: 'A' })).toBe(false)
    expect(graphValid({ commits: [c('A'), c('B'), c('C'), c('D', ['A', 'B', 'C'])], refs: {}, head: 'A' })).toBe(false)
    expect(graphValid({ commits: [], refs: {}, head: 'A' })).toBe(false)
  })
  it('Vorhersage: falsche Karte bleibt markiert, richtige löst', async () => {
    const { S } = await lesson([GIT])
    const P = p(S)
    expect([...S.gitOrder].sort()).toEqual(['o1', 'o2'])
    S.pickGraph('o2'); S.checkGraph(P)
    expect(S.gitWrong).toEqual(['o2']); expect(S.gitPick).toBeNull()
    S.pickGraph('o2'); expect(S.gitPick).toBeNull() // falsche lässt sich nicht mehr wählen
    S.pickGraph('o1'); S.checkGraph(P)
    expect(S.solved).toBe(true)
  })
  it('ohne Optionen: Ausführen macht bereit', async () => {
    const { S } = await lesson([GIT_RUN])
    expect(S.exploreReady).toBe(false)
    S.runGraph(p(S))
    expect(S.exploreReady).toBe(true)
  })
})

describe('sequence', () => {
  it('Plätze: fixe stehen fest, platzierte füllen die freien der Reihe nach', () => {
    const order = ['m1', 'm2', 'm3', 'm4']
    expect(seqSlots(order, ['m1'], [])).toEqual(['m1', null, null, null])
    expect(seqSlots(order, ['m3'], ['m2', 'm1'])).toEqual(['m2', 'm1', 'm3', null])
    expect(seqFirstWrong(['m1', 'm2', 'm4', 'm3'], order)).toBe(2)
    expect(seqFirstWrong(order, order)).toBe(-1)
    expect(seqFirstWrong([null, 'm2'], ['m1', 'm2'])).toBe(0)
  })
  it('Vorrat gemischt; Antippen legt und nimmt zurück, Nachfolgende rücken auf', async () => {
    const { S } = await lesson([SEQ])
    const P = p(S)
    expect(S.seqPool).not.toEqual(['m2', 'm3', 'm4'])
    expect([...S.seqPool].sort()).toEqual(['m2', 'm3', 'm4'])
    S.placeMessage('m3'); S.placeMessage('m2')
    expect(S.seqSlots(P)).toEqual(['m1', 'm3', 'm2', null])
    S.unplaceMessage('m3')
    expect(S.seqSlots(P)).toEqual(['m1', 'm2', null, null])
    expect(S.seqAvailable).toEqual(S.seqPool.filter((x) => x !== 'm2'))
    S.unplaceMessage('m1') // fix: bleibt
    expect(S.seqSlots(P)[0]).toBe('m1')
  })
  it('Prüfen: ab der ersten falschen Position zurück in den Vorrat', async () => {
    const { S } = await lesson([SEQ])
    const P = p(S)
    S.placeMessage('m2'); S.placeMessage('m4')
    S.checkSequence(P) // noch nicht alle gelegt
    expect(S.fails).toBe(0)
    S.placeMessage('m3')
    S.checkSequence(P)
    expect(S.seqGood).toBe(2)
    expect(S.seqSlots(P)).toEqual(['m1', 'm2', null, null])
    S.unplaceMessage('m2'); S.placeMessage('m3'); S.placeMessage('m2'); S.placeMessage('m4')
    S.checkSequence(P)
    expect(S.seqGood).toBe(1)
    expect(S.seqSlots(P)).toEqual(['m1', null, null, null])
    expect(S.canReveal).toBe(true)
    S.reveal()
    expect(S.seqSlots(P)).toEqual(['m1', 'm2', 'm3', 'm4'])
    expect(S.exploreReady).toBe(true)
  })
  it('schon die erste falsch: seqGood 0', async () => {
    const { S } = await lesson([{ ...SEQ, fixed: [] }])
    const P = p(S)
    for (const id of ['m2', 'm1', 'm3', 'm4']) S.placeMessage(id)
    S.checkSequence(P)
    expect(S.seqGood).toBe(0)
    expect(S.seqPlaced).toEqual([])
  })
})

describe('estimate', () => {
  it('rastet log auf 2 gültige Ziffern, nie außerhalb', () => {
    const e = est({})
    expect(roundSig(1234)).toBe(1200)
    expect(roundSig(0.01234)).toBe(0.012)
    expect(estSnap(e, 1234)).toBe(1200)
    expect(estSnap(e, 987654)).toBe(990000)
    expect(estSnap(e, 20.4)).toBe(20)
    expect(estSnap(e, 5e6)).toBe(1000000)
    expect(estSnap(e, 0.2)).toBe(1)
    expect(estSnap(est({ min: 0.1, max: 10, answer: 1, decimals: 2 }), 1.234)).toBe(1.2)
    expect(estStart(e)).toBe(1000)
  })
  it('rastet lin auf step ab min', () => {
    const e = est({ scale: 'lin', min: 0, max: 100, step: 5, answer: 40, tolerance: { abs: 5 } })
    expect(estSnap(e, 42)).toBe(40)
    expect(estSnap(e, 43)).toBe(45)
    expect(estSnap(e, -3)).toBe(0)
    expect(estSnap(est({ scale: 'lin', min: 3, max: 30, step: 5, answer: 13, tolerance: { abs: 3 } }), 10)).toBe(8)
    expect(estSnap(est({ scale: 'lin', min: 0, max: 1, step: 0.1, answer: 0.3, decimals: 1, tolerance: { abs: 0.1 } }), 0.30000000000000004)).toBe(0.3)
    expect(estStart(e)).toBe(50)
    expect(estStart({ ...e, start: 12 })).toBe(10)
  })
  it('−/+ gehen einen Rastschritt', () => {
    const e = est({})
    expect(estNudge(e, 1200, 1)).toBe(1300)
    expect(estNudge(e, 1200, -1)).toBe(1100)
    expect(estNudge(e, 100, -1)).toBe(99)
    expect(estNudge(e, 99, 1)).toBe(100)
    expect(estNudge(e, 10, -1)).toBe(9)
    expect(estNudge(e, 1, -1)).toBe(1)
    expect(estNudge(e, 1000000, 1)).toBe(1000000)
    const l = est({ scale: 'lin', min: 0, max: 10, step: 2, answer: 4, tolerance: { abs: 1 } })
    expect(estNudge(l, 4, 1)).toBe(6)
    expect(estNudge(l, 0, -1)).toBe(0)
  })
  it('Regler 0…1 bildet die Skala ab', () => {
    const e = est({})
    expect(estFromPos(e, 0)).toBe(1)
    expect(estFromPos(e, 1)).toBe(1000000)
    expect(estFromPos(e, 0.5)).toBe(1000)
    expect(estFromPos(est({ scale: 'lin', min: 0, max: 200, answer: 50, tolerance: { abs: 10 } }), 0.25)).toBe(50)
  })
  it('Toleranz: Faktor und Abstand, Zu hoch / Zu niedrig', () => {
    const f = est({})
    expect(estInWindow(f, 14)).toBe(true)
    expect(estInWindow(f, 30)).toBe(true)
    expect(estInWindow(f, 13)).toBe(false)
    expect(estInWindow(f, 31)).toBe(false)
    expect(estVerdict(f, 31)).toBe('high')
    expect(estVerdict(f, 13)).toBe('low')
    const a = est({ scale: 'lin', min: 0, max: 100, answer: 40, tolerance: { abs: 5 } })
    expect(estInWindow(a, 45)).toBe(true)
    expect(estInWindow(a, 35)).toBe(true)
    expect(estVerdict(a, 46)).toBe('high')
  })
  it('Sitzung: Prüfen, Verschieben löscht das Urteil, Lösung stellt den Regler auf answer', async () => {
    const { S } = await lesson([EST])
    const P = p(S)
    expect(S.estValue).toBe(1000)
    S.checkEstimate(P)
    expect(S.estResult).toBe('high')
    S.checkEstimate(P)
    expect(S.fails).toBe(1)
    S.setEstimate(P, 5)
    expect(S.estResult).toBeNull()
    S.checkEstimate(P)
    expect(S.estResult).toBe('low')
    expect(S.canReveal).toBe(true)
    S.reveal()
    expect(S.estValue).toBe(20)
    expect(S.exploreReady).toBe(true)
    const { S: T } = await lesson([EST])
    T.setEstimatePos(p(T), 0.22) // ≈ 21
    T.checkEstimate(p(T))
    expect(T.solved).toBe(true)
  })
})
