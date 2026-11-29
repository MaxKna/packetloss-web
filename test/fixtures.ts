import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Content, readCandidates, type ReadJSON } from '../src/kernel/content'
import { Engine } from '../src/kernel/engine'
import { MemoryKV } from '../src/kernel/store'

/** Liest Quellen aus einem Ordner wie public/content */
export const fsReader = (root: string): ReadJSON => async (p) => JSON.parse(await readFile(join(root, p), 'utf8'))

/** Quellen im Speicher: { "<id>/<datei>": json } */
export const memReader = (files: Record<string, unknown>): ReadJSON => async (p) => {
  if (!(p in files)) throw new Error(`fehlt: ${p}`)
  return JSON.parse(JSON.stringify(files[p]))
}

export const q = (id: string, correct = 0, n = 2) => ({
  id, kind: 'recall', type: 'choice', prompt: `Frage ${id}`,
  options: Array.from({ length: n }, (_, i) => ({ id: `o${i}`, text: `Antwort ${i}`, ...(i === correct ? { correct: true } : {}) })),
  explain: 'weil',
})

export const atom = (id: string, variants = 2) => ({
  id, rev: 1, status: 'reviewed', source: 'human', concept: 'Ein Konzept mit genug Text.', title: `Titel ${id}`,
  requires: [], variants: Array.from({ length: variants }, (_, i) => q(String.fromCharCode(97 + i))),
})

export interface SrcSpec {
  id: string
  version?: number
  sample?: boolean
  minApp?: string
  paths?: { id: string; sections: string[]; color?: string }[]
  sections: { id: string; lessons?: number; prereq?: string[]; level?: string }[]
  /** Abschnitt → Atome; Lektion i fragt atoms[i] ab */
  atoms?: Record<string, string[]>
  addons?: { id: string; path: string; sections: { id: string; after?: string }[] }[]
  code?: Record<string, Record<string, string>>
  placement?: Record<string, { lesson: number }[]>
  checkFirst?: string[]
}

/** Baut Manifest und Pakete einer Quelle */
export function source(spec: SrcSpec): Record<string, unknown> {
  const files: Record<string, unknown> = {}
  const packs = spec.sections.map((s) => ({ section: s.id, file: `${s.id}.json`, version: 1 }))
  files[`${spec.id}/manifest.json`] = {
    format: 2, id: spec.id, version: spec.version ?? 1,
    ...(spec.sample ? { sample: true } : {}),
    ...(spec.minApp ? { minApp: spec.minApp } : {}),
    ...(spec.paths ? { paths: spec.paths.map((p) => ({ id: p.id, name: `Pfad ${p.id}`, short: p.id, color: p.color ?? 'algo', art: 'tree', desc: 'd', sections: p.sections })) } : {}),
    sections: spec.sections.map((s) => ({
      id: s.id, name: `Abschnitt ${s.id}`, sub: 'sub', level: s.level ?? 'Basic', prereq: s.prereq ?? [], art: 'row', desc: 'd',
      lessons: Array.from({ length: s.lessons ?? 2 }, (_, i) => ({ t: `Lektion ${i + 1}`, k: 'entdecken', min: 5 })),
    })),
    packs,
    ...(spec.addons ? { addons: spec.addons.map((a) => ({ ...a, name: `Add-on ${a.id}`, publisher: 'Firma', desc: 'd' })) } : {}),
    ...(spec.code ? { code: spec.code } : {}),
  }
  for (const s of spec.sections) {
    const ids = spec.atoms?.[s.id] ?? []
    const n = s.lessons ?? 2
    files[`${spec.id}/${s.id}.json`] = {
      section: s.id, version: 1,
      atoms: ids.map((a) => atom(a)),
      lessons: Array.from({ length: n }, (_, i) => ({
        index: i,
        steps: [
          ...(spec.checkFirst?.includes(s.id) && i === 0 ? [{ type: 'check', question: { type: 'choice', prompt: 'schon?', options: [{ id: 'a', text: 'ja', correct: true }, { id: 'b', text: 'nein' }] } }] : []),
          { type: 'explore.cardSearch', count: 8, target: 37 },
          ...(ids[i] ? [{ type: 'quiz', atoms: [ids[i]] }] : []),
        ],
      })),
      ...(spec.placement?.[s.id] ? { placement: spec.placement[s.id]!.map((p, i) => ({ ...q(`p${i}`), lesson: p.lesson })) } : {}),
    }
  }
  return files
}

export async function compose(srcs: Record<string, unknown>[], appVersion = '0.4.0'): Promise<Content> {
  const files = Object.assign({}, ...srcs) as Record<string, unknown>
  const ids = [...new Set(Object.keys(files).map((k) => k.split('/')[0]!))]
  return new Content(await readCandidates(memReader(files), ids, appVersion))
}

/** Einfacher Kurs: Pfad algo mit Abschnitten a (2 Lektionen, Atome a1,a2) und b (Atom b1) */
export const basic = (): SrcSpec => ({
  id: 'core',
  paths: [{ id: 'algo', sections: ['a', 'b'] }],
  sections: [{ id: 'a' }, { id: 'b', lessons: 1 }],
  atoms: { a: ['a1', 'a2'], b: ['b1'] },
})

/** Engine mit einstellbarer Uhr */
export function engine(content: Content, start = new Date(2026, 10, 2, 9, 0)) {
  let now = start
  const kv = new MemoryKV()
  const E = new Engine(content, kv, () => now)
  return { E, kv, setNow: (d: Date) => { now = d } }
}
