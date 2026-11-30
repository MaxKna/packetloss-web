// Schritte ab 0.8.0: buckets, terminal, packet, sim (Lesen, Prüfung, Sitzungslogik, Lösung zeigen)
import { describe, expect, it } from 'vitest'
import { DecodeError, decodePack, type LessonStep } from '../src/kernel/content'
import { isExploreOrPredict, SHOWCASE } from '../src/kernel/session'
import { playable } from '../src/kernel/steps'
import { bucketMarks, fmtSim, packetLayout, packetRuler, shortLabel, simBar, simRight } from '../src/kernel/steps08'
import { basic, compose, engine, source } from './fixtures'

const BUCKETS = {
  type: 'buckets', title: 'TCP oder UDP?', lead: 'Sortier.',
  buckets: [{ id: 'tcp', label: 'TCP' }, { id: 'udp', label: 'UDP' }],
  items: [
    { id: 'i1', text: 'Videotelefonie', bucket: 'udp', why: 'Verspätet nützt nichts.' },
    { id: 'i2', text: 'Datei laden', bucket: 'tcp', why: 'Jedes Byte zählt.' },
    { id: 'i3', text: 'SSH', bucket: 'tcp' },
    { id: 'i4', text: 'DNS-Anfrage', bucket: 'udp' },
  ],
  explain: 'TCP vollständig, UDP schnell.',
}
const TERM = {
  type: 'terminal', title: 'Erreichbar?', lead: 'Befehl für Befehl.', lang: 'bash', prompt: 'pc:~$', intro: 'Seite lädt nicht.',
  turns: [
    {
      task: 'Name auflösen?',
      options: [
        { cmd: 'dig +short intern.example', out: '192.0.2.10', ok: true },
        { cmd: 'ping -c 2 intern.example', out: '64 bytes from 192.0.2.10', why: 'Zwei Dinge auf einmal.' },
        { cmd: 'ip addr', out: 'inet 192.0.2.20/24' },
      ],
      after: 'DNS geht.',
    },
    {
      task: 'Port 443?',
      options: [
        { cmd: 'nc -zv 192.0.2.10 443', out: 'Connection refused', ok: true },
        { cmd: 'traceroute 192.0.2.10', why: 'Weg, nicht Dienst.' },
      ],
    },
  ],
  explain: 'Schicht für Schicht.',
}
const PACKET = {
  type: 'packet', title: 'IPv4', lead: '32 Bit je Zeile.', name: 'IPv4-Header', width: 32, unit: 'Bit',
  fields: [
    { id: 'ver', label: 'Version', span: 4, value: '4' },
    { id: 'ihl', label: 'IHL', span: 4, value: '5' },
    { id: 'tos', label: 'DSCP/ECN', span: 8 },
    { id: 'len', label: 'Gesamtlänge', span: 16, value: '60' },
    { id: 'ttl', label: 'TTL', span: 8, value: '64', note: 'Jeder Router zieht 1 ab.' },
    { id: 'proto', label: 'Protokoll', span: 8, value: '6' },
    { id: 'chk', label: 'Prüfsumme', span: 16 },
    { id: 'src', label: 'Quelladresse', span: 32, value: '192.0.2.10' },
  ],
  asks: [
    { q: 'Was verhindert ewiges Kreisen?', answer: 'ttl', why: 'Bei 0 verworfen.' },
    { q: 'Wer hat geschickt?', answer: 'src' },
  ],
  explain: 'Router lesen den Kopf.',
}
const SIM = {
  type: 'sim', title: 'Verlust', lead: 'Dreh.',
  control: { label: 'Paketverlust', unit: '%', values: ['0', '0,1', '1', '2', '5'], start: 0 },
  metrics: [{ id: 'tp', label: 'Durchsatz', unit: 'Mbit/s', max: 100 }, { id: 'rt', label: 'Wiederholungen', unit: 'pro s' }],
  states: [
    { values: { tp: 94, rt: 0 }, text: 'Volle Leitung.' },
    { values: { tp: 60, rt: 9 } },
    { values: { tp: 22, rt: 85 } },
    { values: { tp: 14, rt: 160 } },
    { values: { tp: 6, rt: 380 } },
  ],
  ask: { q: 'Ab wann weniger als ein Viertel?', pick: ['1', '2', '5'], why: 'Schon 1 %.' },
  explain: 'TCP bremst.',
}
const SIM_OPTS = { ...SIM, ask: { q: 'Was passiert?', options: ['steigt', 'fällt', 'bleibt'], answer: 'fällt' } }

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

describe('Lesen', () => {
  it('liest alle vier Typen in eigene Felder', () => {
    const [b, t, k, s] = decodePack(pack([BUCKETS, TERM, PACKET, SIM]), 'a.json').lessons![0]!.steps
    expect(b!.buckets!.items[0]).toEqual(BUCKETS.items[0])
    expect(b!.items).toBeUndefined() // allgemeines `items` (Namenskarten) bleibt leer
    expect(t!.terminal).toMatchObject({ prompt: 'pc:~$', intro: 'Seite lädt nicht.' })
    expect(t!.lang).toBe('bash')
    expect(t!.terminal!.turns[1]!.options[1]).toEqual({ cmd: 'traceroute 192.0.2.10', out: '', ok: false, why: 'Weg, nicht Dienst.' })
    expect(k!.packet).toMatchObject({ width: 32, unit: 'Bit', hide: false })
    expect(k!.packet!.fields[4]!.note).toBe('Jeder Router zieht 1 ab.')
    expect(s!.sim!.states[0]).toEqual({ values: { tp: 94, rt: 0 }, text: 'Volle Leitung.' })
    expect(s!.sim!.ask.pick).toEqual(['1', '2', '5'])
    expect(s!.ask).toBeUndefined() // allgemeines `ask` (Netzplan) bleibt leer
    expect(one({ ...SIM, states: SIM.states.map((x) => ({ values: { ...x.values, rt: 'viele' } })) }).sim!.states[0]!.values.rt).toBe('viele')
    expect(one({ ...PACKET, hide: true }).packet!.hide).toBe(true)
  })
  it('lehnt kaputte Felder ab wie andere Pflichtfelder', () => {
    expect(() => one({ ...BUCKETS, items: [{ id: 'x', text: 'x' }] })).toThrow(DecodeError)
    expect(() => one({ ...TERM, turns: [{ options: [] }] })).toThrow(DecodeError)
    expect(() => one({ ...PACKET, width: 3.5 })).toThrow(DecodeError)
    expect(() => one({ ...SIM, ask: undefined })).toThrow(DecodeError)
    expect(() => one({ ...SIM, states: [{ values: { tp: true } }] })).toThrow(DecodeError)
  })
  it('braucht App 0.8.0, wenn das Manifest es verlangt', async () => {
    const spec = { ...basic(), minApp: '0.8.0' }
    await expect(compose([source(spec)], '0.7.0')).rejects.toThrow()
    expect((await compose([source(spec)], '0.8.0')).paths).toHaveLength(1)
  })
})

describe('playable: was die App nicht darstellen kann, überspringt sie', () => {
  const f = PACKET.fields
  const cases: [string, Record<string, unknown>][] = [
    ['buckets: nur ein Eimer', { ...BUCKETS, buckets: [BUCKETS.buckets[0]] }],
    ['buckets: fünf Eimer', { ...BUCKETS, buckets: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, label: id })) }],
    ['buckets: Eimer doppelt', { ...BUCKETS, buckets: [BUCKETS.buckets[0], BUCKETS.buckets[0]] }],
    ['buckets: unbekannter Eimer', { ...BUCKETS, items: [...BUCKETS.items, { id: 'i5', text: 'x', bucket: 'icmp' }] }],
    ['buckets: Element doppelt', { ...BUCKETS, items: [...BUCKETS.items, BUCKETS.items[0]] }],
    ['terminal: ohne Turn', { ...TERM, turns: [] }],
    ['terminal: keine richtige Option', { ...TERM, turns: [{ task: 't', options: [{ cmd: 'a', out: '' }, { cmd: 'b', out: '' }] }] }],
    ['terminal: zwei richtige', { ...TERM, turns: [{ task: 't', options: [{ cmd: 'a', ok: true }, { cmd: 'b', ok: true }] }] }],
    ['terminal: Befehl doppelt', { ...TERM, turns: [{ task: 't', options: [{ cmd: 'a', ok: true }, { cmd: 'a' }] }] }],
    ['terminal: Befehl mehrzeilig', { ...TERM, turns: [{ task: 't', options: [{ cmd: 'a\nb', ok: true }, { cmd: 'c' }] }] }],
    ['terminal: nur eine Option', { ...TERM, turns: [{ task: 't', options: [{ cmd: 'a', ok: true }] }] }],
    ['packet: Feld ragt über die Zeile', { ...PACKET, fields: [f[0], { id: 'x', label: 'x', span: 32 }] }],
    ['packet: Breite 0', { ...PACKET, width: 0 }],
    ['packet: Breite 33', { ...PACKET, width: 33 }],
    ['packet: Antwort kein Feld', { ...PACKET, asks: [{ q: '?', answer: 'zzz' }] }],
    ['packet: ohne Frage', { ...PACKET, asks: [] }],
    ['packet: Feld-id doppelt', { ...PACKET, fields: [...f, f[0]] }],
    ['packet: span 0', { ...PACKET, fields: [{ id: 'a', label: 'a', span: 0 }, ...f] }],
    ['sim: States passen nicht zu values', { ...SIM, states: SIM.states.slice(1) }],
    ['sim: Metrik fehlt im State', { ...SIM, states: SIM.states.map(() => ({ values: { tp: 1 } })) }],
    ['sim: Balken-Metrik mit Text', { ...SIM, states: SIM.states.map(() => ({ values: { tp: 'viel', rt: 1 } })) }],
    ['sim: pick enthält alle Werte', { ...SIM, ask: { q: '?', pick: SIM.control.values } }],
    ['sim: pick unbekannt', { ...SIM, ask: { q: '?', pick: ['7'] } }],
    ['sim: options und pick zugleich', { ...SIM, ask: { q: '?', pick: ['1'], options: ['a', 'b'], answer: 'a' } }],
    ['sim: weder options noch pick', { ...SIM, ask: { q: '?' } }],
    ['sim: answer nicht unter options', { ...SIM, ask: { q: '?', options: ['a', 'b'], answer: 'c' } }],
    ['sim: start außerhalb', { ...SIM, control: { ...SIM.control, start: 5 } }],
    ['sim: values doppelt', { ...SIM, control: { ...SIM.control, values: ['0', '0', '1', '2', '5'] } }],
    ['sim: max 0', { ...SIM, metrics: [{ id: 'tp', label: 'D', max: 0 }, SIM.metrics[1]] }],
  ]
  for (const [name, step] of cases) {
    it(name, async () => {
      expect(playable(one(step))).toBe(false)
      const { S } = await lesson([step])
      expect(S.steps.map((s) => s.t)).toEqual(['q'])
    })
  }
  it('gültige Schritte bleiben, auch mehrzeilige Felder und sim mit options', async () => {
    const v6 = { ...PACKET, width: 16, unit: undefined, fields: [{ id: 'a', label: 'A', span: 16 }, { id: 'b', label: 'Adresse', span: 64 }, { id: 'c', label: 'C', span: 3 }], asks: [{ q: '?', answer: 'b' }] }
    for (const st of [BUCKETS, TERM, PACKET, SIM, SIM_OPTS, v6]) expect(playable(one(st)), st.type).toBe(true)
    const { S } = await lesson([BUCKETS, TERM, PACKET, SIM])
    expect(S.steps.map((s) => s.t)).toEqual(['buckets', 'terminal', 'packet', 'sim', 'q'])
  })
})

describe('Gemeinsam', () => {
  it('zählen zu Entdecken: ab Fortgeschritten fallen sie beim Überspringen weg', async () => {
    const check = { type: 'check', question: { type: 'choice', prompt: '?', options: [{ id: 'a', text: 'a', correct: true }, { id: 'b', text: 'b' }] } }
    const { S } = await lesson([check, BUCKETS, TERM, PACKET, SIM], 'Fortgeschritten')
    expect(S.steps.slice(1, 5).every(isExploreOrPredict)).toBe(true)
    S.select(0); S.check(); S.skipExplore()
    expect(S.steps.map((s) => s.t)).toEqual(['check', 'q'])
  })
  it('stehen im Rundgang nach den 0.7-Typen und vor der Abfrage', () => {
    const types = SHOWCASE.map((x) => x.type)
    expect(types.slice(-6)).toEqual(['estimate', 'buckets', 'terminal', 'packet', 'sim', 'quiz'])
    expect(SHOWCASE.slice(-5, -1).map((x) => x.label)).toEqual(['Kategorien', 'Terminal', 'Paket zerlegen', 'Simulation'])
  })
  it('Lösung zeigen ändert den Lernstand nicht', async () => {
    const { E, S } = await lesson([SIM_OPTS])
    const P = p(S)
    S.chooseSim(P, 'steigt'); S.checkSim(P); S.chooseSim(P, 'bleibt'); S.checkSim(P)
    S.reveal(); S.next()
    expect(E.state.xp).toBe(0)
    expect(Object.keys(S.first)).toEqual([])
  })
})

describe('buckets', () => {
  it('Marken je einsortiertem Element', () => {
    const b = one(BUCKETS).buckets!
    expect(bucketMarks(b, { i1: 'udp', i2: 'udp' })).toEqual({ i1: true, i2: false })
  })
  it('wählen, ablegen, zurücknehmen; Prüfen erst, wenn alles einsortiert ist', async () => {
    const { S } = await lesson([BUCKETS])
    const P = p(S)
    expect(S.bkPool).not.toEqual(['i1', 'i2', 'i3', 'i4'])
    expect([...S.bkPool].sort()).toEqual(['i1', 'i2', 'i3', 'i4'])
    S.dropInBucket(P, 'tcp') // ohne Auswahl nichts
    expect(S.bkPlace).toEqual({})
    S.tapBucketItem('i1'); expect(S.bkSel).toBe('i1')
    S.tapBucketItem('i1'); expect(S.bkSel).toBeNull()
    S.tapBucketItem('i1'); S.dropInBucket(P, 'tcp')
    expect(S.bkPlace).toEqual({ i1: 'tcp' }); expect(S.bkSel).toBeNull()
    S.tapBucketItem('i1') // im Eimer antippen: zurück
    expect(S.bkPlace).toEqual({})
    S.tapBucketItem('i1'); S.dropInBucket(P, 'tcp')
    S.checkBuckets(P)
    expect(S.fails).toBe(0)
    expect(S.bucketsComplete).toBe(false)
  })
  it('Prüfen: richtige bleiben gesperrt, falsche zurück mit ✗ bis zur nächsten Bewegung; Fehlversuch je Prüfen', async () => {
    const { S } = await lesson([BUCKETS])
    const P = p(S)
    const put = (id: string, b: string) => { S.tapBucketItem(id); S.dropInBucket(P, b) }
    put('i1', 'tcp'); put('i2', 'udp'); put('i3', 'tcp'); put('i4', 'udp')
    expect(S.bucketsComplete).toBe(true)
    S.checkBuckets(P)
    expect(S.fails).toBe(1)
    expect(S.bkLocked.sort()).toEqual(['i3', 'i4'])
    expect(S.bkWrong.sort()).toEqual(['i1', 'i2'])
    expect(S.bkPlace).toEqual({ i3: 'tcp', i4: 'udp' })
    S.tapBucketItem('i3') // gesperrt
    expect(S.bkPlace.i3).toBe('tcp')
    put('i1', 'udp')
    expect(S.bkWrong).toEqual([])
    put('i2', 'udp'); S.checkBuckets(P)
    expect(S.fails).toBe(2)
    expect(S.canReveal).toBe(true)
    put('i2', 'tcp'); S.checkBuckets(P)
    expect(S.solved).toBe(true)
    expect(S.revealed).toBe(false)
    expect(S.exploreReady).toBe(true)
  })
  it('Lösung zeigen legt alles richtig', async () => {
    const { S } = await lesson([BUCKETS])
    const P = p(S)
    for (let k = 0; k < 2; k++) {
      for (const id of S.bkAvailable) { S.tapBucketItem(id); S.dropInBucket(P, 'tcp') }
      S.checkBuckets(P)
    }
    expect(S.fails).toBe(2)
    expect(S.canReveal).toBe(true)
    S.reveal()
    expect(S.bkPlace).toEqual({ i1: 'udp', i2: 'tcp', i3: 'tcp', i4: 'udp' })
    expect(S.solved && S.revealed && S.exploreReady).toBe(true)
  })
})

describe('terminal', () => {
  it('richtiger Befehl wandert in den Verlauf, falscher wird ausgegraut und zählt einmal', async () => {
    const { S } = await lesson([TERM])
    const P = p(S)
    expect([...S.termOrder].sort()).toEqual(TERM.turns[0]!.options.map((o) => o.cmd).sort())
    expect(S.termOrder).not.toEqual(TERM.turns[0]!.options.map((o) => o.cmd))
    S.runCommand(P, 'ip addr')
    expect(S.termWrong).toEqual(['ip addr']); expect(S.termLast).toBe('ip addr'); expect(S.fails).toBe(1)
    S.runCommand(P, 'ip addr') // ausgegraut: zählt nicht
    expect(S.fails).toBe(1)
    S.runCommand(P, 'dig +short intern.example')
    expect(S.termTurn).toBe(1); expect(S.fails).toBe(0); expect(S.termWrong).toEqual([]); expect(S.termLast).toBeNull()
    expect([...S.termOrder].sort()).toEqual(['nc -zv 192.0.2.10 443', 'traceroute 192.0.2.10'])
    expect(S.solved).toBe(false)
    S.runCommand(P, 'nc -zv 192.0.2.10 443')
    expect(S.solved && S.exploreReady).toBe(true)
    expect(S.termTurn).toBe(2)
  })
  it('Lösung zeigen nach 2 Fehlern im selben Turn führt den richtigen aus', async () => {
    const { S } = await lesson([TERM])
    const P = p(S)
    S.runCommand(P, 'ip addr')
    expect(S.canReveal).toBe(false)
    S.runCommand(P, 'ping -c 2 intern.example')
    expect(S.canReveal).toBe(true)
    S.reveal()
    expect(S.termTurn).toBe(1); expect(S.solved).toBe(false); expect(S.canReveal).toBe(false)
    S.runCommand(P, 'traceroute 192.0.2.10')
    expect(S.canReveal).toBe(false) // Fehler zählen je Turn
    S.runCommand(P, 'nc -zv 192.0.2.10 443')
    expect(S.solved).toBe(true); expect(S.revealed).toBe(false)
  })
})

describe('packet', () => {
  it('Raster: Felder von links oben, mehrzeilig nur am Zeilenanfang mit Vielfachem', () => {
    const L = packetLayout(one(PACKET).packet!)!
    expect(L.rows).toBe(3)
    expect(L.cells.map((c) => [c.id, c.row, c.col, c.span, c.rows])).toEqual([
      ['ver', 0, 0, 4, 1], ['ihl', 0, 4, 4, 1], ['tos', 0, 8, 8, 1], ['len', 0, 16, 16, 1],
      ['ttl', 1, 0, 8, 1], ['proto', 1, 8, 8, 1], ['chk', 1, 16, 16, 1], ['src', 2, 0, 32, 1],
    ])
    const v6 = packetLayout({ width: 32, fields: [{ id: 'a', label: 'a', span: 32 }, { id: 's', label: 's', span: 128 }, { id: 'x', label: 'x', span: 8 }] })!
    expect(v6.cells[1]).toEqual({ id: 's', row: 1, col: 0, span: 32, rows: 4 })
    expect(v6.cells[2]).toEqual({ id: 'x', row: 5, col: 0, span: 8, rows: 1 })
    expect(v6.rows).toBe(6)
    // Beispiel aus der ersten Fassung der Spezifikation: Quelladresse ab Spalte 8 passt nicht
    expect(packetLayout({ width: 32, fields: [{ id: 't', label: 't', span: 8 }, { id: 's', label: 's', span: 32 }] })).toBeUndefined()
    expect(packetLayout({ width: 32, fields: [{ id: 's', label: 's', span: 40 }] })).toBeUndefined()
  })
  it('Lineal und Kürzel', () => {
    expect(packetRuler(8)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(packetRuler(32)).toEqual([0, 8, 16, 24, 31])
    expect(shortLabel('Version', 4, 32, 36)).toBe('Ver…')
    expect(shortLabel('Version', 4, 32, 64)).toBe('Version')
    expect(shortLabel('IHL', 4, 32, 36)).toBe('IHL')
    expect(shortLabel('Quelladresse', 32, 32, 36)).toBe('Quelladresse')
  })
  it('Fragen nacheinander: falsch zeigt das Feld, richtig markiert es; nach dem Lösen zeigt Antippen Details', async () => {
    const { S } = await lesson([PACKET])
    const P = p(S)
    S.tapField(P, 'ver')
    expect(S.pkWrong).toBe('ver'); expect(S.fails).toBe(1)
    S.tapField(P, 'ttl')
    expect(S.pkRight).toEqual(['ttl']); expect(S.pkAsk).toBe(1); expect(S.fails).toBe(0); expect(S.pkWrong).toBeNull()
    expect(S.pkLast).toEqual({ ask: 0, revealed: false })
    S.tapField(P, 'ttl'); S.tapField(P, 'len')
    expect(S.canReveal).toBe(true)
    S.reveal()
    expect(S.pkRight).toEqual(['ttl', 'src'])
    expect(S.solved && S.revealed && S.exploreReady).toBe(true)
    S.tapField(P, 'ttl')
    expect(S.pkInfo).toBe('ttl')
    expect(S.fails).toBe(0)
  })
})

describe('sim', () => {
  it('Hilfen: richtig, Balken, Zahlen deutsch', () => {
    const s = one(SIM).sim!
    expect(simRight(s, 0, null)).toBe(false)
    expect(simRight(s, 2, null)).toBe(true)
    const o = one(SIM_OPTS).sim!
    expect(simRight(o, 0, 'fällt')).toBe(true)
    expect(simRight(o, 0, null)).toBe(false)
    expect(simBar(50, 100)).toBe(50)
    expect(simBar(150, 100)).toBe(100)
    expect(simBar(-1, 100)).toBe(0)
    expect(fmtSim(0.6)).toBe('0,6')
    expect(fmtSim(12345.678)).toBe('12.345,68')
    expect(fmtSim('viele')).toBe('viele')
  })
  it('pick: Regler stellen, Prüfen wertet die Stellung; ohne Änderung kein weiterer Versuch', async () => {
    const { S } = await lesson([SIM])
    const P = p(S)
    expect(S.simIdx).toBe(0)
    expect(S.canCheckSim(P)).toBe(true)
    S.checkSim(P); S.checkSim(P)
    expect(S.fails).toBe(1); expect(S.simWrong).toBe(true)
    S.nudgeSim(P, 1)
    expect(S.simIdx).toBe(1); expect(S.simWrong).toBe(false)
    S.nudgeSim(P, -1); S.nudgeSim(P, -1)
    expect(S.simIdx).toBe(0)
    S.setSim(P, 99)
    expect(S.simIdx).toBe(4)
    S.checkSim(P)
    expect(S.solved).toBe(true)
    S.setSim(P, 0) // bleibt bedienbar
    expect(S.simIdx).toBe(0); expect(S.solved).toBe(true)
  })
  it('pick: Lösung zeigen stellt den Regler auf den ersten Wert in pick', async () => {
    const { S } = await lesson([SIM])
    const P = p(S)
    S.checkSim(P); S.nudgeSim(P, 1); S.checkSim(P)
    expect(S.canReveal).toBe(true)
    S.reveal()
    expect(S.simIdx).toBe(2)
    expect(S.solved && S.revealed).toBe(true)
  })
  it('options: erst wählen, dann prüfen; Lösung markiert die Antwort', async () => {
    const { S } = await lesson([{ ...SIM_OPTS, control: { ...SIM.control, start: 3 } }])
    const P = p(S)
    expect(S.simIdx).toBe(3)
    expect(S.canCheckSim(P)).toBe(false)
    S.checkSim(P); expect(S.fails).toBe(0)
    S.chooseSim(P, 'nix'); expect(S.simChoice).toBeNull()
    S.chooseSim(P, 'steigt'); S.checkSim(P)
    expect(S.fails).toBe(1)
    S.chooseSim(P, 'fällt'); S.checkSim(P)
    expect(S.solved).toBe(true)
    S.chooseSim(P, 'steigt'); expect(S.simChoice).toBe('fällt')
  })
})
