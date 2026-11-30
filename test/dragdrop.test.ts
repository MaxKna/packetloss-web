// Ziehen und Ablegen (ab 0.8.1): Ergebnis im Modell, über dieselben Funktionen wie Tippen
import { describe, expect, it } from 'vitest'
import type { LessonStep } from '../src/kernel/content'
import { basic, compose, engine, source } from './fixtures'

const SORT = {
  type: 'sort', title: 'Handshake', lead: 'Ordne.',
  items: [{ id: 's1', text: 'SYN' }, { id: 's2', text: 'SYN-ACK' }, { id: 's3', text: 'ACK' }, { id: 's4', text: 'Daten' }],
}
const MATCH = {
  type: 'match', title: 'Ports', lead: 'Ordne zu.',
  pairs: [{ id: 'p1', left: 'https', right: '443' }, { id: 'p2', left: 'DNS', right: '53' }, { id: 'p3', left: 'http', right: '80' }],
}
const FILL = {
  type: 'fill', title: 'Abbruch', lead: 'Setz ein.', lang: 'py',
  code: 'def fak(n):\n    if n {{a}} 1:\n        return 1\n    return n * fak({{b}})',
  blanks: [{ id: 'a', answer: '<=' }, { id: 'b', answer: 'n - 1' }],
  tiles: ['<=', '>=', 'n - 1', 'n + 1'],
}
const SEQ = {
  type: 'sequence', title: 'TLS', lead: 'Leg sie.',
  actors: [{ id: 'c', label: 'Browser' }, { id: 's', label: 'Server' }],
  messages: [
    { id: 'm1', from: 'c', to: 's', text: 'ClientHello' }, { id: 'm2', from: 's', to: 'c', text: 'ServerHello' },
    { id: 'm3', from: 's', to: 'c', text: 'Finished S' }, { id: 'm4', from: 'c', to: 's', text: 'Finished C' },
  ],
  fixed: ['m1'],
}
const BUCKETS = {
  type: 'buckets', title: 'TCP oder UDP?', lead: 'Sortier.',
  buckets: [{ id: 'tcp', label: 'TCP' }, { id: 'udp', label: 'UDP' }],
  items: [
    { id: 'i1', text: 'Videotelefonie', bucket: 'udp' }, { id: 'i2', text: 'Datei laden', bucket: 'tcp' },
    { id: 'i3', text: 'SSH', bucket: 'tcp' }, { id: 'i4', text: 'DNS-Anfrage', bucket: 'udp' },
  ],
}

async function lesson(step: unknown) {
  const files = source(basic()) as Record<string, any>
  files['core/a.json'].lessons[0].steps = [step, { type: 'quiz', atoms: ['a1'] }]
  const { E } = engine(await compose([files]))
  E.startSection('lesson', 'a')
  const S = E.session!
  return { S, P: (S.current as { p: LessonStep }).p }
}

describe('Ziehen: sort', () => {
  it('verschiebt auf den Platz des Ziels, die anderen rücken; gelöst nichts mehr', async () => {
    const { S, P } = await lesson(SORT)
    S.sortOrder = ['s3', 's1', 's2', 's4']
    S.dragSort('s3', 's2')
    expect(S.sortOrder).toEqual(['s1', 's2', 's3', 's4'])
    expect(S.sortSel).toBe('s3')
    S.dragSort('s4', 's4')
    expect(S.sortOrder).toEqual(['s1', 's2', 's3', 's4'])
    S.checkSort(P)
    expect(S.sortSolved).toBe(true)
    S.dragSort('s1', 's4')
    expect(S.sortOrder).toEqual(['s1', 's2', 's3', 's4'])
  })
})

describe('Ziehen: match', () => {
  it('paart rechts mit links; bestehende Paare beider Seiten werden gelöst', async () => {
    const { S } = await lesson(MATCH)
    S.dragPair('p1', 'p2')
    expect(S.matchPairs).toEqual({ p1: 'p2' })
    S.dragPair('p2', 'p2') // rechtes Element wandert, p1 wird frei
    expect(S.matchPairs).toEqual({ p2: 'p2' })
    S.dragPair('p2', 'p3') // links schon gepaart: altes Paar gelöst
    expect(S.matchPairs).toEqual({ p2: 'p3' })
    expect(S.matchSel).toBeNull()
    S.dragPair('p1', 'p1'); S.dragPair('p2', 'p2'); S.dragPair('p3', 'p3')
    S.checkMatch()
    expect(S.matchSolved).toBe(true)
    S.dragPair('p1', 'p2')
    expect(S.matchPairs.p1).toBe('p1')
  })
  it('falsches Prüfen markiert, Ziehen löscht die Markierung wie Tippen', async () => {
    const { S } = await lesson(MATCH)
    S.dragPair('p1', 'p2'); S.dragPair('p2', 'p1'); S.dragPair('p3', 'p3')
    S.checkMatch()
    expect(S.matchWrong).toEqual(['p1', 'p2'])
    S.dragPair('p1', 'p1')
    expect(S.matchWrong).toEqual([])
  })
})

describe('Ziehen: fill', () => {
  it('füllt die Ziellücke, überschreibt, Bausteine bleiben mehrfach nutzbar; richtige gesperrt', async () => {
    const { S, P } = await lesson(FILL)
    S.dropTile(P, 'n - 1', 'b')
    expect(S.fillVals).toEqual({ a: null, b: 'n - 1' })
    expect(S.fillSel).toBe('a') // wie Tippen: Auswahl springt zur nächsten leeren
    S.dropTile(P, 'n - 1', 'a')
    S.dropTile(P, '<=', 'a')
    expect(S.fillVals).toEqual({ a: '<=', b: 'n - 1' })
    S.dropTile(P, 'n', 'x') // unbekannte Lücke
    expect(S.fillVals).toEqual({ a: '<=', b: 'n - 1' })
    S.dropTile(P, '>=', 'a'); S.checkFill(P)
    expect(S.fillMarks).toEqual({ a: false, b: true })
    S.dropTile(P, 'n + 1', 'b') // geprüft richtig: gesperrt
    expect(S.fillVals.b).toBe('n - 1')
    S.dropTile(P, '<=', 'a'); S.checkFill(P)
    expect(S.solved).toBe(true)
  })
})

describe('Ziehen: sequence', () => {
  it('leerer Platz = nächster freier, belegter = tauschen bzw. Verdrängte zurück in den Vorrat', async () => {
    const { S, P } = await lesson(SEQ)
    S.dropMessage(P, 'm4', 3) // leerer Platz 4 → nächster freier (2)
    expect(S.seqSlots(P)).toEqual(['m1', 'm4', null, null])
    S.dropMessage(P, 'm2', 1) // aus dem Vorrat auf belegt: m4 zurück
    expect(S.seqSlots(P)).toEqual(['m1', 'm2', null, null])
    expect(S.seqAvailable).toContain('m4')
    S.placeMessage('m3'); S.placeMessage('m4')
    S.dropMessage(P, 'm4', 1) // Platz → Platz: tauschen
    expect(S.seqSlots(P)).toEqual(['m1', 'm4', 'm3', 'm2'])
    S.dropMessage(P, 'm2', 0) // fixer Platz nimmt nichts an
    expect(S.seqSlots(P)).toEqual(['m1', 'm4', 'm3', 'm2'])
    S.dropMessage(P, 'm4', null) // zurück in den Vorrat, Nachfolgende rücken auf
    expect(S.seqSlots(P)).toEqual(['m1', 'm3', 'm2', null])
    S.dropMessage(P, 'm3', 3) // gelegte auf leeren Platz: ans Ende der gelegten
    expect(S.seqSlots(P)).toEqual(['m1', 'm2', 'm3', null])
    S.dropMessage(P, 'm4', 3)
    S.checkSequence(P)
    expect(S.solved).toBe(true)
    S.dropMessage(P, 'm4', null)
    expect(S.seqSlots(P)).toEqual(['m1', 'm2', 'm3', 'm4'])
  })
  it('Ablegen löscht den Prüfhinweis wie Tippen', async () => {
    const { S, P } = await lesson(SEQ)
    for (const id of ['m3', 'm2', 'm4']) S.placeMessage(id)
    S.checkSequence(P)
    expect(S.seqGood).toBe(1)
    S.dropMessage(P, 'm2', 1)
    expect(S.seqGood).toBeNull()
  })
})

describe('Ziehen: buckets', () => {
  it('Vorrat → Eimer, Eimer → Eimer, Eimer → Vorrat; richtige sind gesperrt', async () => {
    const { S, P } = await lesson(BUCKETS)
    S.dragBucketItem(P, 'i1', 'tcp')
    expect(S.bkPlace).toEqual({ i1: 'tcp' })
    expect(S.bkSel).toBeNull()
    S.dragBucketItem(P, 'i1', 'udp')
    expect(S.bkPlace).toEqual({ i1: 'udp' })
    S.dragBucketItem(P, 'i1', null)
    expect(S.bkPlace).toEqual({})
    S.dragBucketItem(P, 'i2', null) // liegt schon im Vorrat
    S.dragBucketItem(P, 'i2', 'xyz') // unbekannter Eimer
    expect(S.bkPlace).toEqual({})
    expect(S.bkSel).toBeNull()
    for (const [id, b] of [['i1', 'udp'], ['i2', 'tcp'], ['i3', 'udp'], ['i4', 'udp']] as const) S.dragBucketItem(P, id, b)
    S.checkBuckets(P)
    expect(S.fails).toBe(1)
    expect(S.bkWrong).toEqual(['i3'])
    S.dragBucketItem(P, 'i1', 'tcp') // richtig geprüft: gesperrt
    expect(S.bkPlace.i1).toBe('udp')
    S.dragBucketItem(P, 'i3', 'tcp')
    expect(S.bkWrong).toEqual([])
    S.checkBuckets(P)
    expect(S.solved).toBe(true)
  })
})
