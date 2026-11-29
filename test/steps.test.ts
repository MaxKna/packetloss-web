// Schritte ab 0.5.0: sort, match, subnet, trace (Lesen, Prüfung, Bereitschaft, Lösungslogik) und Subnetz-Rechnung
import { describe, expect, it } from 'vitest'
import { DecodeError, decodePack, type LessonStep } from '../src/kernel/content'
import { isExploreOrPredict } from '../src/kernel/session'
import { playable, shuffleAway, subnetRange } from '../src/kernel/steps'
import { formatIPv4, maskOf, parseIPv4, subnet } from '../src/kernel/subnet'
import { basic, compose, engine, source } from './fixtures'

const SORT = {
  type: 'sort', title: 'Der Verbindungsaufbau', lead: 'Bring die Schritte in die richtige Reihenfolge.',
  items: [{ id: 's1', text: 'SYN' }, { id: 's2', text: 'SYN-ACK' }, { id: 's3', text: 'ACK' }],
  explain: 'Erst danach fließen Daten.',
}
const MATCH = {
  type: 'match', title: 'Ports', lead: 'Ordne zu.',
  pairs: [{ id: 'p1', left: 'https', right: '443' }, { id: 'p2', left: 'DNS', right: '53' }, { id: 'p3', left: 'http', right: '80' }],
  explain: 'Ports sagen, welches Programm gemeint ist.',
}
const SUBNET = {
  type: 'subnet', title: 'Maske', lead: 'Schieb den Regler.', address: '192.168.10.77', prefix: 24, min: 16, max: 30,
  ask: { prompt: 'Genau 62 Geräte?', prefix: 26, explain: '/26 hat 64 Adressen.' },
}
const NODES = [
  { id: 'pc', kind: 'pc', label: 'PC', x: 0.1, y: 0.8 },
  { id: 'sw', kind: 'switch', label: 'Switch', x: 0.4, y: 0.8 },
  { id: 'r', kind: 'router', label: 'Router', x: 0.7, y: 0.5 },
  { id: 'inet', kind: 'internet', label: 'Internet', x: 0.7, y: 0.1 },
]
const TRACE = {
  type: 'trace', title: 'Ein Paket', lead: 'Folge ihm.', nodes: NODES,
  links: [{ a: 'pc', b: 'sw' }, { a: 'sw', b: 'r' }, { a: 'r', b: 'inet' }],
  hops: [
    { at: 'pc', text: 'Los geht es.' },
    { at: 'sw', text: 'Weiter zum Router.' },
    { at: 'r', text: 'NAT.', ask: { prompt: 'Wohin als Nächstes?', answer: 'inet' } },
    { at: 'inet', text: 'Angekommen.' },
  ],
  explain: 'Zurück geht es denselben Weg.',
}

const pack = (steps: unknown[]) => ({ section: 'a', version: 1, atoms: [], lessons: [{ index: 0, steps }] })

/** Lektion a/0 mit den Schritten, dahinter die Abfrage von a1 */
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

describe('Lesen', () => {
  it('liest alle vier Typen; items und ask je nach Typ', () => {
    const P = decodePack(pack([SORT, MATCH, SUBNET, TRACE, { type: 'name', items: [{ symbol: 'R', name: 'Router', desc: 'd' }] }]), 'a.json')
    const [s, m, n, t, name] = P.lessons![0]!.steps
    expect(s!.sortItems).toEqual(SORT.items)
    expect(s!.items).toBeUndefined()
    expect(s!.explain).toBe(SORT.explain)
    expect(m!.pairs).toEqual(MATCH.pairs)
    expect(n).toMatchObject({ address: '192.168.10.77', prefix: 24, min: 16, max: 30, subnetAsk: SUBNET.ask })
    expect(n!.ask).toBeUndefined()
    expect(t!.hops).toHaveLength(4)
    expect(t!.hops![2]!.ask).toEqual({ prompt: 'Wohin als Nächstes?', answer: 'inet' })
    expect(t!.nodes).toHaveLength(4)
    expect(name!.items![0]!.name).toBe('Router')
  })

  it('lehnt kaputte Schritte ab wie andere Pflichtfelder', () => {
    expect(() => decodePack(pack([{ ...SORT, items: [{ id: 's1' }] }]), 'a.json')).toThrow(DecodeError)
    expect(() => decodePack(pack([{ ...MATCH, pairs: [{ id: 'p1', left: 'x' }] }]), 'a.json')).toThrow(DecodeError)
    expect(() => decodePack(pack([{ ...SUBNET, ask: { prompt: '?', prefix: '26' } }]), 'a.json')).toThrow(DecodeError)
    expect(() => decodePack(pack([{ ...TRACE, hops: [{ at: 'pc' }] }]), 'a.json')).toThrow(DecodeError)
  })

  it('braucht App 0.5.0, wenn das Manifest es verlangt', async () => {
    const spec = { ...basic(), minApp: '0.5.0' }
    await expect(compose([source(spec)], '0.4.2')).rejects.toThrow()
    expect((await compose([source(spec)], '0.5.0')).paths).toHaveLength(1)
  })
})

describe('Prüfung: was die App nicht darstellen kann, überspringt sie', () => {
  const cases: [string, Record<string, unknown>][] = [
    ['sort mit einem Eintrag', { ...SORT, items: [{ id: 's1', text: 'a' }] }],
    ['sort mit doppelter ID', { ...SORT, items: [{ id: 's1', text: 'a' }, { id: 's1', text: 'b' }] }],
    ['match mit einem Paar', { ...MATCH, pairs: [MATCH.pairs[0]] }],
    ['match mit doppeltem right', { ...MATCH, pairs: [MATCH.pairs[0], { id: 'p2', left: 'x', right: '443' }] }],
    ['subnet ohne gültige Adresse', { ...SUBNET, address: '192.168.300.1' }],
    ['subnet mit Präfix außerhalb', { ...SUBNET, prefix: 31, max: 32 }],
    ['subnet mit Präfix unter min', { ...SUBNET, prefix: 12 }],
    ['trace mit unbekanntem Gerät', { ...TRACE, hops: [{ at: 'pc', text: 'a' }, { at: 'x', text: 'b' }] }],
    ['trace mit unbekannter Antwort', { ...TRACE, hops: [{ at: 'pc', text: 'a', ask: { prompt: '?', answer: 'x' } }] }],
    ['trace ohne Hops', { ...TRACE, hops: [] }],
  ]
  for (const [name, step] of cases) {
    it(name, async () => {
      expect(playable(decodePack(pack([step]), 'a.json').lessons![0]!.steps[0]!)).toBe(false)
      const { S } = await lesson([step])
      expect(S.steps.map((s) => s.t)).toEqual(['q'])
    })
  }
  it('gültige Schritte bleiben', async () => {
    const { S } = await lesson([SORT, MATCH, SUBNET, TRACE])
    expect(S.steps.map((s) => s.t)).toEqual(['sort', 'match', 'subnet', 'trace', 'q'])
  })
  it('Reglergrenzen: Standard 8…30, nie darüber hinaus', () => {
    expect(subnetRange({ type: 'subnet' })).toEqual({ min: 8, max: 30 })
    expect(subnetRange({ type: 'subnet', min: 4, max: 32 })).toEqual({ min: 8, max: 30 })
    expect(subnetRange({ type: 'subnet', min: 16, max: 28 })).toEqual({ min: 16, max: 28 })
  })
})

describe('Erkunden-Schritte', () => {
  it('zählen zu Entdecken: ab Fortgeschritten fallen sie beim Überspringen weg', async () => {
    const { S } = await lesson([{ type: 'check', question: { type: 'choice', prompt: '?', options: [{ id: 'a', text: 'a', correct: true }, { id: 'b', text: 'b' }] } }, SORT, MATCH, SUBNET, TRACE], 'Fortgeschritten')
    expect(S.steps.slice(1, 5).every(isExploreOrPredict)).toBe(true)
    S.select(0); S.check(); S.skipExplore()
    expect(S.current!.t).toBe('q')
    expect(S.steps.map((s) => s.t)).toEqual(['check', 'q'])
  })
  it('werden nicht bewertet', async () => {
    const { E, S } = await lesson([SORT])
    S.sortOrder = ['s1', 's2', 's3']
    S.checkSort(p(S))
    S.next()
    expect(E.state.xp).toBe(0)
    expect(Object.keys(S.first)).toEqual([])
  })
})

describe('sort', () => {
  it('mischt nie in die richtige Reihenfolge', () => {
    for (const r of [() => 0, () => 0.999999, Math.random]) {
      for (let i = 0; i < 30; i++) expect(shuffleAway(['a', 'b', 'c'], r)).not.toEqual(['a', 'b', 'c'])
    }
    expect(shuffleAway(['a', 'b'], () => 0.999)).toEqual(['b', 'a'])
  })
  it('Prüfen markiert Positionen, erst alles richtig macht bereit', async () => {
    const { S } = await lesson([SORT])
    const st = p(S)
    expect(S.sortOrder).not.toEqual(['s1', 's2', 's3'])
    expect(S.exploreReady).toBe(false)
    S.sortOrder = ['s2', 's1', 's3']
    S.checkSort(st)
    expect(S.sortResult).toEqual([false, false, true])
    expect(S.exploreReady).toBe(false)
    S.moveSort('s1', -1)
    expect(S.sortOrder).toEqual(['s1', 's2', 's3'])
    expect(S.sortResult).toBeNull() // Änderung löscht die Markierung
    expect(S.sortSel).toBe('s1')
    S.moveSort('s1', -1) // am Rand: bleibt
    expect(S.sortOrder).toEqual(['s1', 's2', 's3'])
    S.checkSort(st)
    expect(S.sortSolved).toBe(true)
    expect(S.exploreReady).toBe(true)
    S.moveSortTo(0, 2) // gelöst: nichts verschiebt sich mehr
    expect(S.sortOrder).toEqual(['s1', 's2', 's3'])
  })
  it('Ziehen setzt an die Zielstelle', async () => {
    const { S } = await lesson([SORT])
    S.sortOrder = ['s3', 's1', 's2']
    S.moveSortTo(0, 2)
    expect(S.sortOrder).toEqual(['s1', 's2', 's3'])
    S.selectSort('s2'); expect(S.sortSel).toBe('s2')
    S.selectSort('s2'); expect(S.sortSel).toBeNull()
  })
})

describe('match', () => {
  it('paart, löst, prüft; falsche Paare werden gelöst', async () => {
    const { S } = await lesson([MATCH])
    expect([...S.matchRight].sort()).toEqual(['p1', 'p2', 'p3'])
    expect(S.matchRight).not.toEqual(['p1', 'p2', 'p3'])
    S.tapLeft('p1'); S.tapRight('p2') // falsch
    S.tapLeft('p2'); S.tapRight('p1') // falsch
    expect(S.pairNumber(p(S), 'p1')).toBe(1)
    expect(S.pairNumber(p(S), 'p2')).toBe(2)
    expect(S.matchComplete).toBe(false)
    S.checkMatch() // nicht alle gepaart: nichts passiert
    expect(S.matchWrong).toEqual([])
    S.tapLeft('p3'); S.tapRight('p3')
    expect(S.matchComplete).toBe(true)
    S.checkMatch()
    expect(S.matchWrong.sort()).toEqual(['p1', 'p2'])
    expect(S.matchPairs).toEqual({ p3: 'p3' })
    expect(S.exploreReady).toBe(false)
    // erneutes Antippen löst ein Paar, rechts ohne Wahl ebenso
    S.tapLeft('p3'); expect(S.matchPairs).toEqual({}); expect(S.matchSel).toBe('p3')
    S.tapRight('p3'); expect(S.matchPairs).toEqual({ p3: 'p3' })
    S.tapRight('p3'); expect(S.matchPairs).toEqual({})
    // rechts schon vergeben: wandert zum neu gewählten linken Eintrag
    S.tapLeft('p1'); S.tapRight('p1'); S.tapLeft('p2'); S.tapRight('p1')
    expect(S.matchPairs).toEqual({ p2: 'p1' })
    S.tapLeft('p2') // lösen
    for (const id of ['p1', 'p2', 'p3']) { S.tapLeft(id); S.tapRight(id) }
    S.checkMatch()
    expect(S.matchSolved).toBe(true)
    expect(S.exploreReady).toBe(true)
  })
})

describe('subnet', () => {
  it('mit Frage: Prüfen vergleicht das Präfix', async () => {
    const { S } = await lesson([SUBNET])
    const st = p(S)
    expect(S.prefix).toBe(24)
    expect(S.subnetInfo(st).cidr).toBe('192.168.10.0/24') // abgerundet
    S.setPrefix(st, 25)
    S.checkSubnet(st)
    expect(S.subnetOk).toBe(false)
    expect(S.subnetInfo(st).usable).toBe(126)
    expect(S.exploreReady).toBe(false)
    S.setPrefix(st, 40) // begrenzt auf max
    expect(S.prefix).toBe(30)
    expect(S.subnetOk).toBeNull()
    S.setPrefix(st, 2)
    expect(S.prefix).toBe(16)
    S.setPrefix(st, 26)
    S.checkSubnet(st)
    expect(S.subnetOk).toBe(true)
    expect(S.exploreReady).toBe(true)
    expect(S.subnetInfo(st)).toMatchObject({ cidr: '192.168.10.64/26', mask: '255.255.255.192', usable: 62 })
  })
  it('ohne Frage: bereit, sobald der Regler bewegt wurde', async () => {
    const { ask: _, ...noAsk } = SUBNET
    const { S } = await lesson([noAsk])
    expect(S.exploreReady).toBe(false)
    S.setPrefix(p(S), 24) // gleicher Wert ist keine Bewegung
    expect(S.exploreReady).toBe(false)
    S.setPrefix(p(S), 23)
    expect(S.exploreReady).toBe(true)
  })
})

describe('trace', () => {
  it('Hop für Hop, Frage vor dem Weitergehen, nach dem letzten bereit', async () => {
    const { S } = await lesson([TRACE])
    const st = p(S)
    expect(S.hop).toBe(0)
    expect(S.exploreReady).toBe(false)
    S.tapTrace('inet', st) // ohne Frage ohne Wirkung
    expect(S.hopWrong).toBeNull()
    S.nextHop(st); S.nextHop(st)
    expect(S.hop).toBe(2)
    expect(S.hopNeedsAnswer).toBe(true)
    S.nextHop(st)
    expect(S.hop).toBe(2)
    S.tapTrace('sw', st)
    expect(S.hopWrong).toBe('sw')
    expect(S.hopNeedsAnswer).toBe(true)
    S.tapTrace('inet', st)
    expect(S.hopNeedsAnswer).toBe(false)
    expect(S.exploreReady).toBe(false)
    S.nextHop(st)
    expect(S.hop).toBe(3)
    expect(S.exploreReady).toBe(true)
    S.nextHop(st)
    expect(S.hop).toBe(3)
  })
  it('Frage am letzten Hop muss beantwortet sein', async () => {
    const { S } = await lesson([{ ...TRACE, hops: [{ at: 'pc', text: 'a' }, { at: 'sw', text: 'b', ask: { prompt: '?', answer: 'r' } }] }])
    S.nextHop(p(S))
    expect(S.exploreReady).toBe(false)
    S.tapTrace('r', p(S))
    expect(S.exploreReady).toBe(true)
  })
})

describe('Subnetz-Rechnung', () => {
  it('liest und schreibt IPv4', () => {
    expect(parseIPv4('192.168.10.0')).toBe(0xc0a80a00)
    expect(parseIPv4('255.255.255.255')).toBe(0xffffffff)
    for (const bad of ['', '1.2.3', '1.2.3.4.5', '256.1.1.1', '01.2.3.4', 'a.b.c.d', '1.2.3.-4', ' 1.2.3.4']) expect(parseIPv4(bad), bad).toBeUndefined()
    expect(formatIPv4(0xc0a80a40)).toBe('192.168.10.64')
  })

  it('bekannte Netze', () => {
    expect(subnet(parseIPv4('10.20.30.40')!, 8)).toEqual({
      prefix: 8, cidr: '10.0.0.0/8', mask: '255.0.0.0', network: '10.0.0.0', broadcast: '10.255.255.255',
      first: '10.0.0.1', last: '10.255.255.254', usable: 16777214, bits: '00001010' + '0'.repeat(24),
    })
    expect(subnet(parseIPv4('172.16.5.4')!, 12)).toMatchObject({ mask: '255.240.0.0', network: '172.16.0.0', broadcast: '172.31.255.255', usable: 1048574 })
    expect(subnet(parseIPv4('192.168.10.77')!, 26)).toMatchObject({ cidr: '192.168.10.64/26', mask: '255.255.255.192', broadcast: '192.168.10.127', first: '192.168.10.65', last: '192.168.10.126', usable: 62 })
    expect(subnet(parseIPv4('192.168.1.200')!, 30)).toMatchObject({ mask: '255.255.255.252', network: '192.168.1.200', broadcast: '192.168.1.203', first: '192.168.1.201', last: '192.168.1.202', usable: 2 })
    expect(subnet(parseIPv4('255.255.255.255')!, 24)).toMatchObject({ network: '255.255.255.0', broadcast: '255.255.255.255', last: '255.255.255.254' })
  })

  it('Maske, Netz, Broadcast, Bereich und Anzahl für /8 bis /30', () => {
    // Gegenprobe mit BigInt statt Bitoperationen
    const addrs = ['192.168.10.77', '10.1.2.3', '172.31.255.254', '255.255.255.255', '0.0.0.0', '128.0.0.1']
    const big = (s: string) => s.split('.').reduce((a, x) => a * 256n + BigInt(x), 0n)
    const fmt = (n: bigint) => [24n, 16n, 8n, 0n].map((sh) => String((n >> sh) & 255n)).join('.')
    for (const a of addrs) {
      for (let pre = 8; pre <= 30; pre++) {
        const size = 1n << BigInt(32 - pre)
        const net = (big(a) / size) * size
        const r = subnet(parseIPv4(a)!, pre)
        const w = `${a}/${pre}`
        expect(r.mask, w).toBe(fmt((1n << 32n) - size))
        expect(maskOf(pre).toString(2).replace(/0+$/, '').length, w).toBe(pre)
        expect(r.network, w).toBe(fmt(net))
        expect(r.broadcast, w).toBe(fmt(net + size - 1n))
        expect(r.first, w).toBe(fmt(net + 1n))
        expect(r.last, w).toBe(fmt(net + size - 2n))
        expect(r.usable, w).toBe(Number(size) - 2)
        expect(r.cidr, w).toBe(`${fmt(net)}/${pre}`)
        expect(r.bits, w).toBe(net.toString(2).padStart(32, '0'))
      }
    }
  })
})
