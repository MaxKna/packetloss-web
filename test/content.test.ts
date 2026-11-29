import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Content, NoContent, readCandidates } from '../src/kernel/content'
import { isOlder } from '../src/kernel/version'
import { basic, compose, fsReader, source } from './fixtures'

const pkgVersion = (JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')) as { version: string }).version

describe('Version', () => {
  it('vergleicht numerisch', () => {
    expect(isOlder('0.4.0', '0.10.0')).toBe(true)
    expect(isOlder('0.10.0', '0.9.0')).toBe(false)
    expect(isOlder('0.4.0', '0.4.0')).toBe(false)
    expect(isOlder('0.4', '0.4.1')).toBe(true)
    expect(isOlder('0.4.0', '0.3.0')).toBe(false)
  })
})

describe('Beispielpaket', () => {
  it('lädt aus public/content/sample', async () => {
    const C = new Content(await readCandidates(fsReader(join(import.meta.dirname, '..', 'public', 'content')), ['sample'], pkgVersion))
    expect(C.paths.map((p) => p.id)).toEqual(['demo'])
    expect(C.sources[0]).toMatchObject({ id: 'sample', isSample: true, packs: 1 })
    expect(C.sections.demo!.lessons.every((l) => l.steps !== undefined)).toBe(true)
    expect(C.atoms['demo-router']!.qs[0]!.image).toBe('router')
  })
})

describe('Zusammensetzen', () => {
  it('nimmt das Beispiel nur ersatzweise', async () => {
    const sample = source({ id: 'sample', sample: true, paths: [{ id: 'demo', sections: ['demo'] }], sections: [{ id: 'demo' }] })
    const C = await compose([source(basic()), sample])
    expect(C.paths.map((p) => p.id)).toEqual(['algo'])
    expect(C.source('sample')).toBeUndefined()
    const S = await compose([sample])
    expect(S.paths.map((p) => p.id)).toEqual(['demo'])
  })

  it('wirft ohne Lernpfade', async () => {
    await expect(compose([])).rejects.toBeInstanceOf(NoContent)
  })

  it('lädt Quellen mit Pfaden vor reinen Add-ons, auch wenn die Kennung später kommt', async () => {
    const addon = source({ id: 'aaa', sections: [{ id: 'x' }], atoms: { x: ['x1'] }, addons: [{ id: 'aaa', path: 'algo', sections: [{ id: 'x', after: 'a' }] }] })
    const C = await compose([addon, source({ ...basic(), id: 'zzz' })])
    expect(C.sources.map((s) => s.id)).toEqual(['zzz', 'aaa'])
    expect(C.addons.map((a) => a.id)).toEqual(['aaa'])
  })

  it('fügt Add-on-Abschnitte hinter dem Ziel und hinter vorigen Add-on-Abschnitten ein', async () => {
    const addon = source({
      id: 'extra', sections: [{ id: 'x' }, { id: 'y' }, { id: 'z' }],
      addons: [{ id: 'extra', path: 'algo', sections: [{ id: 'x', after: 'a' }, { id: 'y', after: 'a' }, { id: 'z' }] }],
    })
    const C = await compose([source(basic()), addon])
    expect(C.pathsWithAddons(new Set()).find((p) => p.id === 'algo')!.sections).toEqual(['a', 'b'])
    expect(C.pathsWithAddons(new Set(['extra'])).find((p) => p.id === 'algo')!.sections).toEqual(['a', 'x', 'y', 'b', 'z'])
    // Add-on-Abschnitte gehören immer zum ergänzten Pfad
    expect(C.pathsOf('x').map((p) => p.id)).toEqual(['algo'])
    expect(C.paths.find((p) => p.id === 'algo')!.sections).toEqual(['a', 'b'])
  })

  it('entfernt Voraussetzungen aus nicht geladenen Quellen', async () => {
    const spec = basic()
    spec.sections = [{ id: 'a', prereq: ['b', 'woanders'] }, { id: 'b', lessons: 1 }]
    const C = await compose([source(spec)])
    expect(C.sections.a!.prereq).toEqual(['b'])
  })

  const cases: [string, (s: Record<string, any>) => void, string][] = [
    ['Lernpfad doppelt', (f) => { f['two/manifest.json'].paths[0].id = 'algo' }, 'Lernpfad algo doppelt'],
    ['Abschnitt doppelt', (f) => { f['two/manifest.json'].sections[0].id = 'a'; f['two/manifest.json'].paths[0].sections = ['a']; f['two/manifest.json'].packs = [] }, 'Abschnitt a doppelt'],
    ['Atom doppelt', (f) => { f['two/q.json'].atoms[0].id = 'a1' }, 'Atom a1 doppelt'],
    ['Abschnitt fehlt', (f) => { f['two/manifest.json'].paths[0].sections.push('nirgends') }, 'Abschnitt nirgends fehlt'],
    ['Abschnitt ohne Pfad', (f) => { f['two/manifest.json'].paths[0].sections = [] }, 'Abschnitt q gehört zu keinem Lernpfad'],
    ['Atom fehlt', (f) => { f['two/q.json'].lessons[0].steps.push({ type: 'quiz', atoms: ['gibtsnicht'] }) }, 'Atom gibtsnicht fehlt'],
    ['Add-on-Pfad fehlt', (f) => { f['two/manifest.json'].addons = [{ id: 'ad', name: 'n', publisher: 'p', desc: 'd', path: 'nix', sections: [] }] }, 'Lernpfad nix fehlt'],
    ['Add-on doppelt', (f) => { f['two/manifest.json'].addons = [{ id: 'ad1', name: 'n', publisher: 'p', desc: 'd', path: 'algo', sections: [] }] }, 'Add-on ad1 doppelt'],
    ['Code-Beispiel doppelt', (f) => { f['two/manifest.json'].code = { SAMPLE: { py: 'anders' } } }, 'Code-Beispiel SAMPLE doppelt'],
    ['minApp zu neu', (f) => { f['two/manifest.json'].minApp = '9.0.0' }, 'braucht App 9.0.0'],
    ['Kennung passt nicht', (f) => { f['two/manifest.json'].id = 'drei' }, 'Kennung drei passt nicht zum Ordner two'],
    ['Format', (f) => { f['two/manifest.json'].format = 3 }, 'Format 3 nicht unterstützt'],
    ['Paket passt nicht', (f) => { f['two/q.json'].version = 9 }, 'q.json passt nicht zum Manifest'],
    ['Dateiname', (f) => { f['two/manifest.json'].packs[0].file = '../q.json' }, 'Dateiname ../q.json ungültig'],
    ['kaputt', (f) => { delete f['two/q.json'].atoms }, 'nicht lesbar'],
  ]
  for (const [name, mutate, reason] of cases) {
    it(`lässt die Quelle weg: ${name}`, async () => {
      const one = basic()
      one.code = { SAMPLE: { py: 'print(1)' } }
      one.addons = [{ id: 'ad1', path: 'algo', sections: [] }]
      const two = source({ id: 'two', paths: [{ id: 'other', sections: ['q'] }], sections: [{ id: 'q', lessons: 1 }], atoms: { q: ['q1'] } })
      mutate(two as Record<string, any>)
      const C = await compose([source(one), two])
      expect(C.rejected).toEqual({ two: reason })
      expect(C.source('two')).toBeUndefined()
      expect(C.paths.map((p) => p.id)).toEqual(['algo'])
    })
  }

  it('nimmt gleiche Code-Beispiele hin', async () => {
    const one = basic(); one.code = { SAMPLE: { py: 'x' } }
    const C = await compose([source(one), source({ id: 'two', paths: [{ id: 'o', sections: ['q'] }], sections: [{ id: 'q' }], code: { SAMPLE: { py: 'x' } } })])
    expect(C.rejected).toEqual({})
  })
})

// Echte Inhalte aus content-sources (lokal, nicht in der CI)
const root = join(import.meta.dirname, '..', 'public', 'content')
const hasReal = existsSync(join(root, 'core', 'manifest.json'))
describe.skipIf(!hasReal)('echte Inhalte aus content-sources', () => {
  it('lädt alle Quellen ohne Ablehnung', async () => {
    const ids = (JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8')) as { sources: string[] }).sources
    const C = new Content(await readCandidates(fsReader(root), ids, pkgVersion))
    expect(C.rejected).toEqual({})
    expect(C.source('sample')).toBeUndefined()
    expect(C.paths.length).toBeGreaterThan(0)
    expect(C.atomOrder.length).toBeGreaterThan(10)
    // jede Lektion fragt nur vorhandene Atome ab, jeder Abschnitt hat einen Pfad
    for (const sid of C.sectionOrder) expect(C.pathsOf(sid).length).toBeGreaterThan(0)
    if (C.source('radiologie')) {
      const netz = C.pathsWithAddons(new Set(['radiologie'])).find((p) => p.id === 'netz')!
      const plain = C.paths.find((p) => p.id === 'netz')!
      expect(netz.sections.length).toBeGreaterThan(plain.sections.length)
      expect(netz.sections.indexOf('rad-ti')).toBe(netz.sections.indexOf('netz-internet') + 1)
    }
  })
})
