// @vitest-environment happy-dom
// Rauchtest der Oberfläche: rendert alle Tabs und spielt jede Lektion aller geladenen Inhalte durch.
import { describe, expect, it } from 'vitest'
import { render } from 'preact'
import { act } from 'preact/test-utils'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Content, Q, Sec, readCandidates } from '../src/kernel/content'
import { Engine } from '../src/kernel/engine'
import { MemoryKV } from '../src/kernel/store'
import { App } from '../src/ui/App'
import { fsReader } from './fixtures'

const root = join(import.meta.dirname, '..', 'public', 'content')
const ids = existsSync(join(root, 'sources.json'))
  ? (JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8')) as { sources: string[] }).sources
  : ['sample']
const load = async () => new Content(await readCandidates(fsReader(root), ids, '0.4.0'))

function mount(E: Engine) {
  document.body.innerHTML = '<div id="app"></div>'
  const el = document.getElementById('app')!
  act(() => { render(<App engine={E} />, el) })
  return el
}
const click = (el: Element | null | undefined) => {
  if (!el) throw new Error('Element fehlt')
  act(() => { (el as HTMLElement).click() })
}
const byText = (sel: string, text: string) =>
  [...document.querySelectorAll(sel)].find((e) => e.textContent?.includes(text))

describe('Oberfläche', () => {
  it('rendert alle Tabs und eine Lektion über die Bedienung', async () => {
    const C = await load()
    const E = new Engine(C, new MemoryKV())
    for (const a of C.addons) E.setAddon(a.id, true)
    const el = mount(E)
    expect(el.textContent).toContain('heute · git log --graph')
    expect(el.textContent).toContain('Nichts fällig')
    click(byText('.tabbar button', 'Kurse'))
    expect(el.textContent).toContain('Lernpfade')
    click(document.querySelector('.tile'))
    expect(el.textContent).toContain('pfad/')
    // ersten Abschnitt mit spielbarer Lektion öffnen
    const P = E.paths[0]!
    const idx = P.sections.findIndex((s) => Sec.firstPlayable(C.section(s)) !== undefined)
    click(document.querySelectorAll('.secrow')[idx])
    expect(el.textContent).toContain('voraussetzungen')
    click(byText('.btn', 'Von vorn beginnen'))
    expect(E.session).not.toBeNull()
    expect(document.querySelector('.session')).not.toBeNull()
    // Schritte über die Oberfläche abarbeiten
    for (let guard = 0; guard < 200 && E.session && !E.session.atEnd; guard++) {
      const S = E.session
      const st = S.current!
      if (st.t === 'cardSearch') {
        for (const c of [...document.querySelectorAll('.pcard')]) { if (S.found) break; click(c) }
        if (!S.found) for (let i = 0; i < 20 && !S.found; i++) act(() => S.flipSorted(Math.floor((S.lo + S.hi) / 2)))
      } else if (st.t === 'doubling') {
        click(byText('.btn', 'Verdoppeln'))
      } else if (st.t === 'topology') {
        for (const n of [...document.querySelectorAll('.topo .node')]) click(n)
        const ask = byText('.foot .btn', 'Zur Frage')
        if (ask) { click(ask); click(document.querySelector('.topo .node')) }
      } else if (st.t === 'q' || st.t === 'predict' || st.t === 'check') {
        const q = S.question(st)!
        const pos = S.perm.indexOf(Q.answerIndex(q)!)
        click((q.type === 'fill' ? document.querySelectorAll('.token') : document.querySelectorAll('.opt'))[pos])
        click(byText('.foot .btn', 'Prüfen'))
        expect(document.querySelector('.foot.ok')).not.toBeNull()
      }
      const next = byText('.foot .btn', 'Weiter') ?? byText('.foot .btn', 'Alles machen') ?? byText('.foot .btn', 'Los geht')
      click(next)
    }
    expect(E.session!.atEnd).toBe(true)
    expect(el.ownerDocument.body.textContent).toContain('lektion abgeschlossen')
    click(byText('.foot .btn', 'Zum Pfad'))
    expect(E.session).toBeNull()
    click(byText('.tabbar button', 'Heute'))
    expect(el.textContent).toContain('laufend')
    click(byText('.tabbar button', 'Gedächtnis'))
    expect(el.textContent).toContain('konzepte in der wiederholung')
    click(byText('.tabbar button', 'Einstellungen'))
    expect(el.textContent).toContain('sicherung')
    click(byText('.btn', 'Tag vorspulen'))
    expect(E.day).toBe(1)
  })

  it('spielt jede Lektion jedes Abschnitts durch, ohne dass das Rendern scheitert', async () => {
    const C = await load()
    let lessons = 0
    for (const sid of C.sectionOrder) {
      const s = C.section(sid)
      s.lessons.forEach((L, li) => {
        if (!L.steps) return
        const E = new Engine(C, new MemoryKV())
        for (const a of C.addons) E.setAddon(a.id, true)
        mount(E)
        act(() => E.startSection('lesson', sid, li))
        const S = E.session
        expect(S, `${sid}/${li}`).not.toBeNull()
        for (let guard = 0; guard < 300 && !S!.atEnd; guard++) {
          const st = S!.current!
          act(() => {
            switch (st.t) {
              case 'cardSearch':
                if (st.p.sorted) while (!S!.found) S!.flipSorted(Math.floor((S!.lo + S!.hi) / 2))
                else for (let i = 0; i < S!.cards.length && !S!.found; i++) S!.flipUnsorted(i)
                break
              case 'doubling': S!.doubleN(); S!.jumpMillion(); break
              case 'topology':
                for (const n of st.p.nodes ?? []) S!.tapNode(n.id, st.p)
                if (st.p.ask) { S!.startAsk(st.p); S!.tapNode(st.p.ask.answer, st.p) }
                break
              case 'q': case 'predict': case 'check': case 'cp': {
                const q = S!.question(st)!
                S!.select((Q.answerIndex(q)! + (guard % 3 === 0 ? 1 : 0)) % q.choices.length)
                if (st.t !== 'cp') S!.check()
                break
              }
              default: break
            }
          })
          act(() => { if (st.t === 'cp') S!.cpAnswer(false); else S!.next() })
        }
        expect(S!.atEnd, `${sid}/${li}`).toBe(true)
        expect(document.body.textContent).toContain('abgeschlossen')
        lessons++
      })
    }
    expect(lessons).toBeGreaterThan(0)
  })

  it('Einstufung und Wiederholung rendern', async () => {
    const C = await load()
    const E = new Engine(C, new MemoryKV())
    mount(E)
    const sid = Object.keys(C.placement)[0]
    if (sid) {
      act(() => E.startSection('placement', sid))
      const S = E.session!
      while (!S.atEnd) act(() => { S.select(0); S.cpAnswer(false) })
      expect(document.body.textContent).toContain('einstufung abgeschlossen')
      act(() => E.endSession())
    }
    const atom = C.atomOrder[0]!
    act(() => { E.grade(atom, false, false, 0, false); while (!E.isDue(atom)) E.advanceDay() })
    act(() => E.startSession('review'))
    expect(document.body.textContent).toContain('wiederholung ·')
    expect(document.querySelectorAll('.opt').length).toBeGreaterThan(1)
  })
})
