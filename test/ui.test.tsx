// @vitest-environment happy-dom
// Rauchtest der Oberfläche: rendert alle Tabs und spielt jede Lektion aller geladenen Inhalte durch.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'preact'
import { act } from 'preact/test-utils'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Content, Q, Sec, readCandidates, type LessonStep } from '../src/kernel/content'
import type { SessionModel } from '../src/kernel/session'
import { fillIds } from '../src/kernel/steps'
import { Engine } from '../src/kernel/engine'
import { MemoryKV } from '../src/kernel/store'
import { App } from '../src/ui/App'
import { fsReader } from './fixtures'

const root = join(import.meta.dirname, '..', 'public', 'content')
const ids = existsSync(join(root, 'sources.json'))
  ? (JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8')) as { sources: string[] }).sources
  : ['sample']
const load = async () => new Content(await readCandidates(fsReader(root), ids, '0.8.0'))

let mounted: Element | null = null
/** Rendert die App neu; die vorige wird abgebaut, damit ihr Router nicht mithört. `hash` simuliert einen Deep Link. */
function mount(E: Engine, hash = '') {
  if (mounted) act(() => { render(null, mounted!) })
  history.replaceState(null, '', location.pathname + hash)
  document.body.innerHTML = '<div id="app"></div>'
  const el = document.getElementById('app')!
  act(() => { render(<App engine={E} />, el) })
  mounted = el
  return el
}
afterEach(() => {
  if (mounted) act(() => { render(null, mounted!) })
  mounted = null
})
/** happy-dom kennt window.confirm nicht; die Rückfrage wird ersetzt */
const stubConfirm = (answer: boolean) => {
  const f = vi.fn((_?: string) => answer)
  window.confirm = f
  return f
}
const back = () => act(() => { history.back() })
const forward = () => act(() => { history.forward() })
const key = (k: string, target: EventTarget = document) =>
  act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })) })
const click = (el: Element | null | undefined) => {
  if (!el) throw new Error('Element fehlt')
  act(() => { (el as HTMLElement).click() })
}
const NEW: string[] = ['fill', 'bugline', 'stepper', 'gitgraph', 'sequence', 'estimate']
const NEW08: string[] = ['buckets', 'terminal', 'packet', 'sim']
/** Löst einen Schritt ab 0.7.0 bzw. 0.8.0 über das Modell, wie eine Person es täte (ohne „Lösung zeigen“) */
function solveNew(S: SessionModel, p: LessonStep) {
  if (p.fill) { for (const id of fillIds(p.fill.code)) S.tapTile(p, p.fill.blanks.find((b) => b.id === id)!.answer); S.checkFill(p) }
  if (p.bugline) { S.selectLine(p.bugline.answer); S.checkLine(p) }
  if (p.stepper) {
    for (let f = 0; f < p.stepper.frames.length; f++) {
      const ask = p.stepper.frames[S.frame]!.ask
      if (ask) S.pickValue(p, ask.answer)
      S.goFrame(p, 1)
    }
  }
  if (p.gitgraph) { if (p.gitgraph.options) { S.pickGraph(p.gitgraph.answer!); S.checkGraph(p) } else S.runGraph(p) }
  if (p.sequence) { for (const m of p.sequence.messages) S.placeMessage(m.id); S.checkSequence(p) }
  if (p.estimate) { S.setEstimate(p, p.estimate.answer); S.checkEstimate(p) }
  if (p.buckets) {
    for (const it of p.buckets.items) { S.tapBucketItem(it.id); S.dropInBucket(p, it.bucket) }
    S.checkBuckets(p)
  }
  if (p.terminal) for (const t of p.terminal.turns) S.runCommand(p, t.options.find((o) => o.ok)!.cmd)
  if (p.packet) for (const a of p.packet.asks) S.tapField(p, a.answer)
  if (p.sim) {
    if (p.sim.ask.pick) S.setSim(p, p.sim.control.values.indexOf(p.sim.ask.pick[0]!))
    else S.chooseSim(p, p.sim.ask.answer!)
    S.checkSim(p)
  }
}
const byText = (sel: string, text: string) =>
  [...document.querySelectorAll(sel)].find((e) => e.textContent?.includes(text))

describe('Oberfläche', () => {
  it('Heute: Titel, Karte „Als Nächstes“, ab der vierten offenen Wiederholung zusammengefasst, Debug nur im Demo-Modus', async () => {
    const C = await load()
    const E = new Engine(C, new MemoryKV())
    const P = E.paths.find((p) => C.atomOrder.filter((a) => C.pathOfAtom(a) === p.id).length >= 4)!
    const atoms = C.atomOrder.filter((a) => C.pathOfAtom(a) === P.id).slice(0, 5)
    act(() => { for (const a of atoms) E.grade(a, false, false, 0, false); E.advanceDay() })
    const el = mount(E)
    expect(el.querySelector('h1')?.textContent).toBe('Heute')
    expect(el.querySelector('.lead')?.textContent).toBe(`${atoms.length} Wiederholungen offen`)
    const card = el.querySelector('.nextup')!
    expect(card.textContent).toContain('Als Nächstes')
    expect(card.textContent).toContain(`${atoms.length} Wiederholungen`)
    expect(card.querySelectorAll('.btn').length).toBe(1)
    // Drei Wiederholungen einzeln, der Rest in einer Zeile
    const rows = [...el.querySelectorAll('.git .r')].map((r) => r.textContent ?? '')
    expect(rows.filter((t) => t.includes('Wiederholung ·')).length).toBe(3)
    const more = atoms.length - 3
    expect(rows.some((t) => t.includes(more === 1 ? '1 weitere Wiederholung' : `${more} weitere Wiederholungen`))).toBe(true)
    // Debug-Elemente nur im Demo-Modus
    expect(el.querySelector('[aria-label="Debug"]')).toBeNull()
    expect(el.textContent).not.toContain('Tag vorspulen')
    act(() => E.setDemo(true))
    expect(el.querySelector('[aria-label="Debug"]')).not.toBeNull()
    expect(el.textContent).toContain('Tag vorspulen')
    click(card.querySelector('.btn'))
    expect(E.session?.kind).toBe('review')
  })

  it('Gedächtnis: drei Kennzahlen, Konzepte eingeklappt, Details nach Antippen, Kurve hinter „Wie funktioniert das?“', async () => {
    const C = await load()
    const E = new Engine(C, new MemoryKV())
    const sid = C.sectionOrder.find((s) => C.atomsOf(s).length > 0)!
    const atoms = C.atomsOf(sid)
    act(() => { E.state.courses[sid] = 'active'; E.grade(atoms[0]!, true, false, 0, false); E.advanceDay(); E.advanceDay() })
    const el = mount(E, '#/gedaechtnis')
    expect(el.querySelectorAll('.stat').length).toBe(3)
    expect(el.querySelector('.stat')?.textContent).toBe('1Fällig heute')
    expect(el.querySelectorAll('.atomrow').length).toBe(0)
    const head = byText('.disc', C.section(sid).name)!
    expect(head.textContent).toContain(atoms.length === 1 ? '1 Konzept' : `${atoms.length} Konzepte`)
    expect(head.textContent).toContain('1 fällig')
    click(head)
    expect(el.querySelectorAll('.atomrow').length).toBe(1)
    expect(el.querySelector('.atomrow')?.textContent).not.toContain('Stufe')
    click(el.querySelector('.atomrow'))
    expect(el.querySelector('.atomrow')?.textContent).toMatch(/Stufe \d von 6/)
    expect(el.querySelector('.howto')).toBeNull()
    click(byText('.disc', 'Wie funktioniert das?'))
    expect(el.querySelector('.howto svg')).not.toBeNull()
  })

  it('Rückmeldung nach falscher Antwort: Antworttext ohne Code-Kasten, Überschriften in Normalschreibung', async () => {
    const C = await load()
    const E = new Engine(C, new MemoryKV())
    mount(E)
    const atom = C.atomOrder.find((a) => C.atoms[a]!.qs.length > 0 && C.atoms[a]!.qs.every((q) => q.type !== 'fill' && !q.mono))!
    act(() => { E.grade(atom, true, false, 0, false); while (!E.isDue(atom)) E.advanceDay() })
    act(() => E.startSession('review'))
    const S = E.session!, q = S.question(S.current!)!
    const wrong = S.perm.findIndex((i) => i !== Q.answerIndex(q))
    click(document.querySelectorAll('.opt')[wrong])
    click(byText('.foot .btn', 'Prüfen'))
    const foot = document.querySelector('.foot.bad')!
    expect(foot.querySelector('.verdict')?.textContent).toBe('✗ Nicht ganz')
    expect(foot.textContent).toContain(`Richtig wäre: ${Q.rightText(q)}`)
    expect(foot.querySelector('code')).toBeNull()
    expect(foot.textContent).toContain('Kommt in dieser Session nochmal, anders gefragt.')
  })

  it('rendert alle Tabs und eine Lektion über die Bedienung', async () => {
    const C = await load()
    const E = new Engine(C, new MemoryKV())
    for (const a of C.addons) E.setAddon(a.id, true)
    const el = mount(E)
    expect(el.querySelector('h1')?.textContent).toBe('Heute')
    expect(el.textContent).toContain('Starte einen Abschnitt im Tab Kurse')
    click(byText('.tabbar button', 'Kurse'))
    expect(el.textContent).toContain('Lernpfade')
    click(document.querySelector('.tile'))
    expect(el.querySelector('h1')?.textContent).toBe(E.paths[0]!.name)
    // ersten Abschnitt mit spielbarer Lektion öffnen
    const P = E.paths[0]!
    const idx = P.sections.findIndex((s) => Sec.firstPlayable(C.section(s)) !== undefined)
    click(document.querySelectorAll('.secrow')[idx])
    expect(el.textContent).toContain('Voraussetzungen')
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
      } else if ('p' in st && (NEW.includes(st.t) || NEW08.includes(st.t))) {
        act(() => solveNew(S, st.p))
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
    expect(el.ownerDocument.body.textContent).toContain('Lektion abgeschlossen')
    click(byText('.foot .btn', 'Zum Pfad'))
    expect(E.session).toBeNull()
    click(byText('.tabbar button', 'Heute'))
    expect(el.textContent).toContain('Laufende Abschnitte')
    click(byText('.tabbar button', 'Gedächtnis'))
    expect(el.textContent).toContain('In Wiederholung')
    click(byText('.tabbar button', 'Einstellungen'))
    expect(el.textContent).toContain('Sicherung')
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
              case 'fill': case 'bugline': case 'stepper': case 'gitgraph': case 'sequence': case 'estimate':
              case 'buckets': case 'terminal': case 'packet': case 'sim':
                solveNew(S!, st.p)
                break
              default: break
            }
          })
          if ('p' in st && (NEW.includes(st.t) || NEW08.includes(st.t))) expect(S!.exploreReady, `${sid}/${li} ${st.t}`).toBe(true)
          act(() => { if (st.t === 'cp') S!.cpAnswer(false); else S!.next() })
        }
        expect(S!.atEnd, `${sid}/${li}`).toBe(true)
        expect(document.body.textContent).toContain('abgeschlossen')
        lessons++
      })
    }
    expect(lessons).toBeGreaterThan(0)
  }, 60_000) // läuft über alle Inhalte, wächst mit jedem Abschnitt

  it('Einstufung und Wiederholung rendern', async () => {
    const C = await load()
    const E = new Engine(C, new MemoryKV())
    mount(E)
    const sid = Object.keys(C.placement)[0]
    if (sid) {
      act(() => E.startSection('placement', sid))
      const S = E.session!
      while (!S.atEnd) act(() => { S.select(0); S.cpAnswer(false) })
      expect(document.body.textContent).toContain('Einstufung abgeschlossen')
      act(() => E.endSession())
    }
    const atom = C.atomOrder[0]!
    act(() => { E.grade(atom, false, false, 0, false); while (!E.isDue(atom)) E.advanceDay() })
    act(() => E.startSession('review'))
    expect(document.body.textContent).toContain('Wiederholung ·')
    expect(document.querySelectorAll('.opt').length).toBeGreaterThan(1)
  })

  it('Browser-Zurück navigiert innerhalb der App, auch aus einer Session heraus', async () => {
    const C = await load()
    const E = new Engine(C, new MemoryKV())
    const el = mount(E)
    expect(location.hash).toBe('#/heute')
    click(byText('.tabbar button', 'Kurse'))
    expect(location.hash).toBe('#/kurse')
    click(document.querySelector('.tile'))
    const P = E.paths[0]!
    expect(location.hash).toBe(`#/kurse/pfad/${P.id}`)
    const idx = P.sections.findIndex((s) => Sec.firstPlayable(C.section(s)) !== undefined)
    const sid = P.sections[idx]!
    click(document.querySelectorAll('.secrow')[idx])
    const secHash = `#/kurse/pfad/${P.id}/abschnitt/${sid}`
    expect(location.hash).toBe(secHash)

    back()
    expect(E.coursesPath).toEqual([{ kind: 'path', id: P.id }])
    expect(el.querySelector('h1')?.textContent).toBe(P.name)
    back()
    expect(E.coursesPath).toEqual([])
    expect(el.textContent).toContain('Lernpfade')
    back()
    expect(E.tab).toBe('today')
    expect(el.querySelector('h1')?.textContent).toBe('Heute')
    forward(); forward(); forward()
    expect(E.tab).toBe('courses')
    expect(location.hash).toBe(secHash)
    expect(el.textContent).toContain('Voraussetzungen')

    // Session bekommt einen eigenen Eintrag; Zurück fragt nach
    click(byText('.btn', 'Von vorn beginnen'))
    expect(E.session).not.toBeNull()
    expect(location.hash).toBe(`${secHash}/session`)
    const ask = stubConfirm(false)
    back()
    expect(ask).toHaveBeenCalledTimes(1)
    expect(E.session).not.toBeNull()
    expect(location.hash).toBe(`${secHash}/session`)
    ask.mockReturnValue(true)
    back()
    expect(E.session).toBeNull()
    expect(location.hash).toBe(secHash)
    expect(document.querySelector('.session')).toBeNull()
    // Vorwärts in die beendete Session öffnet keine Session
    forward()
    expect(E.session).toBeNull()
    expect(location.hash).toBe(secHash)

    // Schließen-Knopf entfernt den Session-Eintrag wieder, Zurück führt danach zum Pfad
    act(() => E.startSection('lesson', sid))
    expect(location.hash).toBe(`${secHash}/session`)
    click(document.querySelector('.session [aria-label="Session beenden"]'))
    expect(E.session).toBeNull()
    expect(location.hash).toBe(secHash)
    back()
    expect(E.coursesPath).toEqual([{ kind: 'path', id: P.id }])
  })

  it('übernimmt einen Deep Link und ignoriert Unbekanntes', async () => {
    const C = await load()
    const P = (new Engine(C, new MemoryKV())).paths[0]!
    let E = new Engine(C, new MemoryKV())
    let el = mount(E, `#/kurse/pfad/${P.id}`)
    expect(E.tab).toBe('courses')
    expect(el.querySelector('h1')?.textContent).toBe(P.name)
    E = new Engine(C, new MemoryKV())
    el = mount(E, '#/kurse/pfad/gibt-es-nicht/session')
    expect(E.tab).toBe('courses')
    expect(E.coursesPath).toEqual([])
    expect(E.session).toBeNull()
    expect(location.hash).toBe('#/kurse')
    E = new Engine(C, new MemoryKV())
    el = mount(E, '#/quatsch')
    expect(E.tab).toBe('today')
    expect(el.querySelector('h1')?.textContent).toBe('Heute')
  })

  it('bedient eine Abfrage mit der Tastatur: 1–9 wählt, Enter prüft und geht weiter, Esc fragt nach', async () => {
    const C = await load()
    const E = new Engine(C, new MemoryKV())
    mount(E)
    const atom = C.atomOrder.find((a) => (C.atoms[a]?.qs.length ?? 0) > 0)!
    act(() => { E.grade(atom, false, false, 0, false); while (!E.isDue(atom)) E.advanceDay() })
    act(() => E.startSession('review'))
    const S = E.session!
    const st = S.current!
    const q = S.question(st)!
    expect(document.querySelectorAll('.opt .key').length).toBe(Math.min(9, S.perm.length))
    // Enter ohne Auswahl tut nichts, Prüfen ist gesperrt
    key('Enter')
    expect(S.checked).toBe(false)
    key('2')
    expect(S.sel).toBe(S.perm[1])
    expect(document.querySelectorAll('.opt')[1]!.getAttribute('aria-checked')).toBe('true')
    key(String(S.perm.indexOf(Q.answerIndex(q)!) + 1))
    expect(S.sel).toBe(Q.answerIndex(q))
    // Esc mitten in der Session: Rückfrage, abgelehnt bleibt die Session
    const ask = stubConfirm(false)
    key('Escape')
    expect(ask).toHaveBeenCalledTimes(1)
    expect(E.session).toBe(S)
    // Enter auf einer fokussierten Antwort prüft statt neu zu wählen
    const opt = document.querySelectorAll<HTMLButtonElement>('.opt')[0]!
    opt.focus()
    key('Enter', opt)
    expect(S.checked).toBe(true)
    expect(document.querySelector('.foot.ok')).not.toBeNull()
    // Nach dem Prüfen ändern Ziffern nichts mehr
    key('1')
    expect(S.sel).toBe(Q.answerIndex(q))
    key('Enter')
    expect(S.atEnd).toBe(true)
    expect(document.body.textContent).toContain('Wiederholung abgeschlossen')
    // Am Ende schließt Esc ohne Rückfrage
    key('Escape')
    expect(ask).toHaveBeenCalledTimes(1)
    expect(E.session).toBeNull()
    expect(location.hash).toBe('#/heute')
  })

  it('spielt die Beispiel-Lektion mit sort, match, subnet und trace über Maus und Tastatur', async () => {
    const C = new Content(await readCandidates(fsReader(root), ['sample'], '0.8.0'))
    const E = new Engine(C, new MemoryKV())
    mount(E)
    const li = C.section('demo').lessons.findIndex((L) => L.steps?.some((s) => s.type === 'trace'))
    act(() => E.startSection('lesson', 'demo', li))
    const S = E.session!
    const types = S.steps.map((s) => s.t)
    for (const t of ['sort', 'match', 'subnet', 'trace']) expect(types).toContain(t)
    const foot = () => document.querySelector<HTMLButtonElement>('.foot .btn:last-child')!
    for (let guard = 0; guard < 40 && !S.atEnd; guard++) {
      const st = S.current!
      switch (st.t) {
        case 'topology':
          for (const n of [...document.querySelectorAll('.topo .node')]) click(n)
          click(byText('.foot .btn', 'Zur Frage')); click(document.querySelector('.topo .node'))
          break
        case 'sort': {
          const want = (st.p.sortItems ?? []).map((x) => x.id)
          expect(S.sortOrder).not.toEqual(want)
          expect(foot().textContent).toBe('Prüfen')
          key('Enter') // falsch geprüft: Hinweis, nicht bereit
          expect(document.querySelector('.hint')?.textContent).toContain('an der richtigen Stelle')
          expect(document.querySelectorAll('.sortitem.wrong').length).toBeGreaterThan(0)
          expect(S.exploreReady).toBe(false)
          // mit Klick wählen, mit ↑ verschieben
          want.forEach((id, t) => {
            if (S.sortSel !== id) click(document.querySelector(`.sortmain[data-id="${id}"]`))
            while (S.sortOrder.indexOf(id) > t) key('ArrowUp')
          })
          // ↓ und ↑ auf dem fokussierten Eintrag
          const last = document.querySelector<HTMLButtonElement>(`.sortmain[data-id="${want[0]}"]`)!
          key('ArrowDown', last); expect(S.sortOrder.indexOf(want[0]!)).toBe(1)
          key('ArrowUp', document.querySelector(`.sortmain[data-id="${want[0]}"]`)!); expect(S.sortOrder).toEqual(want)
          // Pfeilknöpfe am gewählten Eintrag
          click(document.querySelector('.sortitem.sel [aria-label="nach unten"]'))
          click(document.querySelector('.sortitem.sel [aria-label="nach oben"]'))
          expect(S.sortOrder).toEqual(want)
          key('Enter')
          expect(S.sortSolved).toBe(true)
          expect(document.querySelector('.solved')?.textContent).toContain(st.p.explain!)
          expect(foot().textContent).toBe('Weiter')
          break
        }
        case 'match': {
          const pairs = st.p.pairs ?? []
          expect(foot().disabled).toBe(true)
          const left = (id: string) => [...document.querySelectorAll('.match .matchcol')[0]!.querySelectorAll('.mitem')][pairs.findIndex((x) => x.id === id)]
          const right = (id: string) => [...document.querySelectorAll('.match .matchcol')[1]!.querySelectorAll('.mitem')][S.matchRight.indexOf(id)]
          // erst alles um eins verschoben (falsch), dann richtig
          pairs.forEach((x, i) => { click(left(x.id)); click(right(pairs[(i + 1) % pairs.length]!.id)) })
          expect(document.querySelectorAll('.mitem .badge').length).toBe(pairs.length * 2)
          key('Enter')
          expect(S.matchWrong).toHaveLength(pairs.length)
          expect(document.querySelector('.hint')?.textContent).toContain('stimmen nicht')
          expect(document.querySelectorAll('.match .mitem.wrong').length).toBe(pairs.length)
          pairs.forEach((x) => { click(left(x.id)); click(right(x.id)) })
          key('Enter')
          expect(S.matchSolved).toBe(true)
          expect(document.querySelector('.solved')?.textContent).toContain(st.p.explain!)
          break
        }
        case 'subnet': {
          const target = st.p.subnetAsk!.prefix
          expect(document.querySelector('.cidr')?.textContent).toBe('192.168.10.0/24')
          while (S.prefix < target - 1) key('ArrowRight')
          key('Enter')
          expect(document.querySelector('.hint')?.textContent).toMatch(/Noch nicht: [\d.]+ nutzbare Adressen/)
          key('ArrowRight')
          key('ArrowLeft'); key('ArrowRight')
          expect(S.prefix).toBe(target)
          expect(document.querySelector('.subnet')?.textContent).toContain('255.255.255.192')
          expect(document.querySelectorAll('.bits .bit.net').length).toBe(target)
          key('Enter')
          expect(S.subnetSolved).toBe(true)
          expect(document.querySelector('.solved')?.textContent).toContain('62')
          break
        }
        case 'trace': {
          const hops = st.p.hops ?? []
          expect(document.querySelector('.topo .packet')).not.toBeNull()
          for (let h = 0; h < hops.length - 1; h++) {
            expect(document.querySelector('.infopanel')?.textContent).toContain(hops[h]!.text)
            const ask = hops[h]!.ask
            if (ask) {
              expect(foot().disabled).toBe(true)
              key('Enter'); expect(S.hop).toBe(h)
              const wrong = [...document.querySelectorAll<HTMLButtonElement>('.topo .node')].find((n) => n.getAttribute('aria-label') !== st.p.nodes!.find((x) => x.id === ask.answer)!.label)
              click(wrong)
              expect(document.querySelector('.hint')).not.toBeNull()
              const right = [...document.querySelectorAll<HTMLButtonElement>('.topo .node')].find((n) => n.getAttribute('aria-label') === st.p.nodes!.find((x) => x.id === ask.answer)!.label)!
              click(right)
              // Fokus bleibt auf dem jetzt gesperrten Gerät: Enter geht trotzdem weiter
              const now = [...document.querySelectorAll<HTMLButtonElement>('.topo .node')].find((n) => n.getAttribute('aria-label') === right.getAttribute('aria-label'))!
              expect(now.disabled).toBe(true)
              key('Enter', now)
              expect(S.hop).toBe(h + 1)
              continue
            }
            if (h > 0) expect(document.querySelectorAll('.topo svg.links g.hi').length).toBe(1)
            key('Enter')
            expect(S.hop).toBe(h + 1)
          }
          expect(S.exploreReady).toBe(true)
          expect(document.querySelector('.solved')?.textContent).toContain(st.p.explain!)
          break
        }
        case 'q': {
          const q = S.question(st)!
          click(document.querySelectorAll('.opt')[S.perm.indexOf(Q.answerIndex(q)!)])
          click(byText('.foot .btn', 'Prüfen'))
          break
        }
        default: break
      }
      expect(S.exploreReady || st.t === 'q').toBe(true)
      key('Enter')
    }
    expect(S.atEnd).toBe(true)
    expect(document.body.textContent).toContain('Lektion abgeschlossen')
  })

  it('spielt die Beispiel-Lektion mit den Schritten ab 0.7.0 über Maus und Tastatur', async () => {
    const C = new Content(await readCandidates(fsReader(root), ['sample'], '0.8.0'))
    const E = new Engine(C, new MemoryKV())
    mount(E)
    const li = C.section('demo').lessons.findIndex((L) => L.steps?.some((s) => s.type === 'fill'))
    act(() => E.startSection('lesson', 'demo', li))
    const S = E.session!
    expect(S.steps.map((s) => s.t)).toEqual([...NEW, 'q'])
    const foot = () => document.querySelector<HTMLButtonElement>('.foot .btn:last-child')!
    const reveal = () => byText('.foot .btn, .btn', 'Lösung zeigen')
    for (let guard = 0; guard < 20 && !S.atEnd; guard++) {
      const st = S.current!
      const p = 'p' in st ? st.p : undefined
      switch (st.t) {
        case 'fill': {
          const f = p!.fill!
          expect(document.querySelector('.langtag')?.textContent).toBe('py')
          expect(document.querySelectorAll('.codebox .cl').length).toBe(4)
          expect(foot().textContent).toBe('Erst alle Lücken füllen')
          expect(foot().disabled).toBe(true)
          // falsch über Kacheln (Maus) und Ziffern, dann prüfen
          const wrongTile = f.tiles.findIndex((t) => !f.blanks.some((b) => b.answer === t))
          click(document.querySelectorAll('.token')[wrongTile]); key(String(wrongTile + 1))
          expect(S.fillComplete).toBe(true)
          key('Enter')
          expect(document.querySelectorAll('.blankbox.wrong').length).toBe(2)
          expect(document.querySelector('.hint')?.textContent).toContain('Auch fak(0) soll enden.')
          expect(reveal()).toBeUndefined()
          // Lücke antippen, Rücktaste, ←/→
          key(String(wrongTile + 1)); key(String(wrongTile + 1))
          click(document.querySelectorAll('.blankbox')[1]); click(document.querySelectorAll('.blankbox')[1])
          expect(S.fillVals.b).toBeNull()
          key('ArrowLeft'); key('Backspace')
          expect(S.fillVals.a).toBeNull()
          key('Enter') // nicht alle gefüllt: nichts
          expect(S.fails).toBe(1)
          key(String(wrongTile + 1)); key(String(wrongTile + 1)); key('Enter')
          expect(S.fails).toBe(2)
          // Enter löst nie „Lösung zeigen“ aus
          expect(foot().disabled).toBe(true)
          key('Enter')
          expect(S.solved).toBe(false)
          click(reveal())
          expect(S.revealed).toBe(true)
          expect(document.querySelector('.solved')?.textContent).toContain('Lösung')
          expect(document.querySelector('.solved')?.textContent).toContain(p!.explain!)
          break
        }
        case 'bugline': {
          const b = p!.bugline!
          expect(foot().textContent).toBe('Erst eine Zeile antippen')
          click(document.querySelector('.cl.line[data-line="1"]'))
          key('Enter')
          expect(document.querySelector('.cl.line.wrong')).not.toBeNull()
          expect(document.querySelector('.hint')?.textContent).toContain(b.notes!['1']!)
          key('ArrowDown'); key('ArrowDown'); key('ArrowDown'); key('ArrowDown')
          expect(S.bugSel).toBe(4)
          key('Enter')
          expect(document.querySelector('.hint')?.textContent).toContain('Zeile 4')
          key('ArrowUp'); key('ArrowUp'); key('ArrowUp') // ohne Auswahl beginnt ↑ unten
          expect(S.bugSel).toBe(b.answer)
          key('Enter')
          expect(S.solved).toBe(true)
          expect(document.querySelector('.solved')?.textContent).toContain('So stimmt es:')
          expect(document.querySelector('.fixline')?.textContent).toBe(b.fix)
          break
        }
        case 'stepper': {
          const s = p!.stepper!
          expect(document.querySelector('.cl.cur .ln')?.textContent).toBe(String(s.frames[0]!.line))
          expect(byText('.foot .btn', 'Zurück')!.hasAttribute('disabled')).toBe(true)
          key('Enter'); key('ArrowRight')
          expect(S.frame).toBe(2)
          expect(document.querySelectorAll('.vars tr.changed').length).toBe(1) // x; summe ist gefragt
          expect(document.querySelector('.vars td')?.textContent).toContain('5')
          expect([...document.querySelectorAll('.vars td')].some((td) => td.textContent === '?')).toBe(true)
          expect(foot().textContent).toBe('Erst den Wert wählen')
          key('Enter'); expect(S.frame).toBe(2)
          key('1')
          expect(document.querySelector('.token.wrong')).not.toBeNull()
          expect(document.querySelector('.hint')?.textContent).toContain('rechne die Zeile nach')
          click(document.querySelector('.token[aria-label="15"]'))
          click(reveal())
          expect(S.stepperAsking).toBe(false)
          key('ArrowLeft'); key('ArrowRight')
          expect(document.querySelector('.infopanel')?.textContent).toContain('= 8')
          key('Enter')
          click(document.querySelector(`.token[aria-label="${s.frames[3]!.ask!.answer}"]`))
          expect(document.querySelector('.infopanel')?.textContent).toContain('8 + 2 = 10')
          expect(foot().textContent).toBe('Weiter')
          expect(document.querySelector('.solved')?.textContent).toContain(p!.explain!)
          break
        }
        case 'gitgraph': {
          const g = p!.gitgraph!
          expect(document.querySelector('.cmds')?.textContent).toBe('$ git merge feature')
          expect(document.querySelectorAll('.gcard').length).toBe(g.options!.length)
          expect(document.querySelector('.gitbox svg')?.getAttribute('aria-label')).toContain('HEAD → main')
          const wrongPos = S.gitOrder.findIndex((id) => id !== g.answer)
          key(String(wrongPos + 1)); key('Enter')
          expect(document.querySelector('.gcard.wrong')?.textContent).toContain(g.options!.find((o) => o.id === S.gitOrder[wrongPos])!.why!)
          click(document.querySelectorAll('.gcard')[S.gitOrder.indexOf(g.answer!)])
          key('Enter')
          expect(document.querySelector('.gcard.right')).not.toBeNull()
          break
        }
        case 'sequence': {
          const q = p!.sequence!
          expect(document.querySelectorAll('.seqrow.fixed').length).toBe(q.fixed.length)
          expect(document.querySelectorAll('.seqrow.empty').length).toBe(q.messages.length - q.fixed.length)
          expect(foot().textContent).toBe('Erst alle Nachrichten legen')
          // falsch: umgekehrt legen
          const rest = q.messages.map((m) => m.id).filter((id) => !q.fixed.includes(id))
          for (const id of [...rest].reverse()) click(byText('.seqtile', q.messages.find((m) => m.id === id)!.text))
          key('Enter')
          expect(document.querySelector('.hint')?.textContent).toBe('Bis Nachricht 1 stimmt es.')
          expect(document.querySelectorAll('.seqtile').length).toBe(rest.length)
          // per Ziffer legen, per Rücktaste und Antippen zurücknehmen
          key('1'); key('1'); key('Backspace')
          expect(S.seqPlaced).toHaveLength(1)
          click(document.querySelector('.seqrow.placed'))
          expect(S.seqPlaced).toHaveLength(0)
          for (const id of rest) key(String(S.seqAvailable.indexOf(id) + 1))
          key('Enter')
          expect(S.solved).toBe(true)
          expect(document.querySelectorAll('.seqrow.right').length).toBe(q.messages.length)
          break
        }
        case 'estimate': {
          expect(document.querySelector('.estval')?.textContent).toBe('1.000')
          key('Enter')
          expect(document.querySelector('.hint')?.textContent).toBe('Zu hoch.')
          act(() => S.setEstimate(p!, 18))
          key('ArrowLeft'); key('ArrowRight'); key('ArrowRight')
          expect(S.estValue).toBe(19)
          click(document.querySelector('[aria-label="mehr"]'))
          key('Enter')
          expect(document.querySelector('.solved')?.textContent).toContain('Genau: 20 Vergleiche')
          break
        }
        case 'q': {
          const q = S.question(st)!
          click(document.querySelectorAll('.opt')[S.perm.indexOf(Q.answerIndex(q)!)])
          click(byText('.foot .btn', 'Prüfen'))
          break
        }
        default: break
      }
      expect(S.exploreReady || st.t === 'q').toBe(true)
      key('Enter')
    }
    expect(S.atEnd).toBe(true)
    expect(document.body.textContent).toContain('Lektion abgeschlossen')
  })

  it('spielt die Beispiel-Lektion mit den Schritten ab 0.8.0 über Maus und Tastatur', async () => {
    const C = new Content(await readCandidates(fsReader(root), ['sample'], '0.8.0'))
    const E = new Engine(C, new MemoryKV())
    mount(E)
    const li = C.section('demo').lessons.findIndex((L) => L.steps?.some((s) => s.type === 'buckets'))
    act(() => E.startSection('lesson', 'demo', li))
    const S = E.session!
    expect(S.steps.map((s) => s.t)).toEqual([...NEW08, 'q'])
    const foot = () => document.querySelector<HTMLButtonElement>('.foot .btn:last-child')!
    const reveal = () => byText('.foot .btn', 'Lösung zeigen')
    for (let guard = 0; guard < 20 && !S.atEnd; guard++) {
      const st = S.current!
      const p = 'p' in st ? st.p : undefined
      switch (st.t) {
        case 'buckets': {
          const b = p!.buckets!
          const tile = (id: string) => byText('.bkpool .bktile', b.items.find((x) => x.id === id)!.text)!
          const head = (bid: string) => [...document.querySelectorAll<HTMLButtonElement>('.bkhead')][b.buckets.findIndex((x) => x.id === bid)]!
          expect(document.querySelectorAll('.bucket').length).toBe(b.buckets.length)
          expect(foot().textContent).toBe('Erst alles einsortieren')
          expect(head('tcp').disabled).toBe(true)
          // alles in den ersten Eimer: per Maus (Kachel, dann Eimer) und per Tastatur (Ziffer Kachel, Ziffer Eimer)
          click(tile(S.bkAvailable[0]!))
          expect(document.querySelector('.bktile.sel')).not.toBeNull()
          click(head(b.buckets[0]!.id))
          while (S.bkAvailable.length > 0) { key('1'); key('1') }
          expect(foot().textContent).toBe('Prüfen')
          // im Eimer antippen nimmt zurück
          click(document.querySelector('.bkitems .bktile.placed'))
          expect(S.bkAvailable).toHaveLength(1)
          key('1'); key('1')
          key('Enter')
          const wrong = b.items.filter((x) => x.bucket !== b.buckets[0]!.id)
          expect(S.fails).toBe(1)
          expect(document.querySelectorAll('.bkpool .bktile.wrong').length).toBe(wrong.length)
          expect(document.querySelectorAll('.bkitems .bktile.right').length).toBe(b.items.length - wrong.length)
          expect(document.querySelector('.hint')?.textContent).toContain(wrong[0]!.why!)
          expect(document.querySelector('.hint')?.textContent).toContain('✗')
          // richtig einsortieren
          for (const it of wrong) { click(tile(it.id)); click(head(it.bucket)) }
          expect(document.querySelector('.bkpool .bktile.wrong')).toBeNull()
          key('Enter')
          expect(S.solved).toBe(true)
          expect(document.querySelector('.solved')?.textContent).toContain(p!.explain!)
          break
        }
        case 'terminal': {
          const t = p!.terminal!
          expect(document.querySelector('.term .langtag')?.textContent).toBe('bash')
          expect(document.body.textContent).toContain(t.intro!)
          expect(foot().disabled).toBe(true)
          expect(foot().textContent).toBe('Erst den richtigen Befehl wählen')
          // Turn 1: zwei falsche (Ziffer und Klick), dann Lösung zeigen
          const wrong0 = t.turns[0]!.options.filter((o) => !o.ok)
          key(String(S.termOrder.indexOf(wrong0[0]!.cmd) + 1))
          expect(document.querySelector('.hint')?.textContent).toContain(wrong0[0]!.why!)
          expect(document.querySelector('.hint .term')?.textContent).toContain(wrong0[0]!.out.split('\n')[0]!)
          expect(document.querySelector<HTMLButtonElement>('.termopt.wrong')?.disabled).toBe(true)
          expect(reveal()).toBeUndefined()
          click(byText('.termopt', wrong0[1]!.cmd))
          key('Enter') // Enter löst „Lösung zeigen“ nie aus
          expect(S.termTurn).toBe(0)
          click(reveal())
          expect(S.termTurn).toBe(1)
          const log = () => document.querySelector('.term[role=log]')!.textContent!
          expect(log()).toContain(`${t.prompt} ${t.turns[0]!.options.find((o) => o.ok)!.cmd}`)
          expect(log()).toContain(`# ${t.turns[0]!.after}`)
          expect(document.body.textContent).toContain(t.turns[1]!.task)
          // Turn 2: richtig per Klick
          click(byText('.termopt', t.turns[1]!.options.find((o) => o.ok)!.cmd))
          expect(S.solved).toBe(true)
          expect(S.revealed).toBe(false)
          expect(log()).toContain('Connection refused')
          expect(document.querySelector('.solved')?.textContent).toContain(p!.explain!)
          break
        }
        case 'packet': {
          const k = p!.packet!
          expect(document.querySelectorAll('.pkfield').length).toBe(k.fields.length)
          expect(document.querySelector('.pkruler')?.textContent).toContain('31')
          expect(foot().textContent).toBe('Erst das Feld antippen')
          const fieldEl = (id: string) => document.querySelectorAll<HTMLButtonElement>('.pkfield')[k.fields.findIndex((f) => f.id === id)]!
          // Kürzel im Feld, voller Name für Screenreader und als Tooltip
          expect(fieldEl('ver').getAttribute('aria-label')).toContain('Version: 4, 4 Bit')
          expect(fieldEl('ver').title).toBe('Version')
          for (let a = 0; a < k.asks.length; a++) {
            const ask = k.asks[a]!
            expect(document.body.textContent).toContain(ask.q)
            const wrongId = k.fields.find((f) => f.id !== ask.answer)!.id
            click(fieldEl(wrongId))
            expect(document.querySelector('.pkfield.wrong .pkmk')?.textContent).toBe('✗')
            expect(document.querySelector('.hint')?.textContent).toContain(`Das ist ${k.fields.find((f) => f.id === wrongId)!.label}.`)
            const target = fieldEl(ask.answer)
            target.focus(); key('Enter', target)
            act(() => target.click())
            expect(fieldEl(ask.answer).classList.contains('right')).toBe(true)
            expect(fieldEl(ask.answer).getAttribute('aria-label')).toContain('richtig')
            if (ask.why && a < k.asks.length - 1) expect(document.querySelector('.solved')?.textContent).toContain(ask.why)
          }
          expect(S.solved).toBe(true)
          expect(document.querySelector('.solved')?.textContent).toContain(p!.explain!)
          click(fieldEl('ttl'))
          expect(document.querySelector('.comment')?.textContent).toContain(k.fields.find((f) => f.id === 'ttl')!.note!)
          break
        }
        case 'sim': {
          const s = p!.sim!
          const val = () => document.querySelector('.simval')?.textContent
          expect(val()).toBe(s.control.values[0])
          expect(document.querySelectorAll('.simbar').length).toBe(s.metrics.filter((m) => m.max).length)
          expect(document.querySelector<HTMLElement>('.simbar > i')!.style.width).toBe(`${s.states[0]!.values.tp}%`)
          expect(document.querySelector('.comment')?.textContent).toBe(s.states[0]!.text)
          key('Enter')
          expect(document.querySelector('.hint')?.textContent).toContain('Noch nicht – probier den Regler aus.')
          key('Enter') // ohne Änderung kein weiterer Versuch
          expect(S.fails).toBe(1)
          key('ArrowRight')
          expect(val()).toBe(s.control.values[1])
          expect(document.querySelector('.hint')).toBeNull()
          expect(document.body.textContent).toContain('0,6') // Dezimalkomma
          click(document.querySelector('[aria-label="mehr"]'))
          click(document.querySelector('[aria-label="weniger"]'))
          key('Enter')
          expect(S.fails).toBe(2)
          click(reveal())
          expect(val()).toBe(s.ask.pick![0])
          expect(document.querySelector('.solved')?.textContent).toContain('Lösung')
          expect(document.querySelector('.solved')?.textContent).toContain(s.ask.why!)
          key('ArrowRight') // Regler bleibt bedienbar
          expect(S.simIdx).toBe(s.control.values.indexOf(s.ask.pick![0]!) + 1)
          break
        }
        case 'q': {
          const q = S.question(st)!
          click(document.querySelectorAll('.opt')[S.perm.indexOf(Q.answerIndex(q)!)])
          click(byText('.foot .btn', 'Prüfen'))
          break
        }
        default: break
      }
      expect(S.exploreReady || st.t === 'q').toBe(true)
      key('Enter')
    }
    expect(S.atEnd).toBe(true)
    expect(document.body.textContent).toContain('Lektion abgeschlossen')
  })

  it('Rundgang: die Schritte ab 0.7.0 und 0.8.0 lassen sich einzeln öffnen', async () => {
    const C = new Content(await readCandidates(fsReader(root), ['sample'], '0.8.0'))
    const E = new Engine(C, new MemoryKV())
    mount(E)
    for (const t of [...NEW, ...NEW08]) {
      act(() => E.startShowcase(t))
      expect(E.session!.steps.map((s) => s.t)).toEqual([t])
      expect(document.querySelector('.session')?.textContent).toContain(`· ${t}`)
      act(() => E.endSession())
    }
  })

  it('Tagesbudget: Hinweis-Dialog statt Sperre, Einstellungen → Lernen', async () => {
    const C = await load()
    const E = new Engine(C, new MemoryKV())
    const el = mount(E)
    const sid = C.sectionOrder.find((s) => Sec.firstPlayable(C.section(s)) !== undefined && E.lessonAtoms(s, Sec.firstPlayable(C.section(s))!).length > 0)!
    const li = Sec.firstPlayable(C.section(sid))!
    const own = new Set(E.lessonAtoms(sid, li))
    const others = C.atomOrder.filter((a) => !own.has(a)).slice(0, 12)
    expect(others.length).toBeGreaterThan(0)
    // Das Beispielpaket hat wenige Atome: Budget direkt auf die schon gelernten setzen, dann überschreitet jede neue Lektion es
    act(() => { E.prefs = { budget: others.length, demo: false }; for (const a of others) E.grade(a, true, false, 0, false) })
    act(() => E.requestLesson(sid, li))
    expect(E.session).toBeNull()
    const dlg = document.querySelector('[role=alertdialog]')
    expect(dlg?.textContent).toContain('Für heute hast du genug Neues')
    expect(dlg?.textContent).toContain(`schon ${others.length} neue Konzepte`)
    expect(byText('.dialog .btn', 'Wiederholen')).toBeUndefined() // nichts fällig
    click(byText('.dialog .btn', 'Später'))
    expect(document.querySelector('[role=alertdialog]')).toBeNull()
    act(() => E.requestLesson(sid, li))
    click(byText('.dialog .btn', 'Trotzdem weiter'))
    expect(E.session).not.toBeNull()
    act(() => E.endSession())
    click(byText('.tabbar button', 'Einstellungen'))
    expect(el.textContent).toContain('Neue Konzepte pro Tag')
    click(byText('.pill', '20'))
    expect(E.prefs.budget).toBe(20)
    click(document.querySelector('[aria-label="Demo-Modus"]'))
    expect(E.prefs.demo).toBe(true)
    click(byText('.tabbar button', 'Heute'))
    expect(el.textContent).toContain(`Neu heute: ${E.newToday} · Demo-Modus`)
  })

  describe('Ziehen mit Pointer-Events (Finger, Maus)', () => {
    const pe = (type: string, x: number, y: number, pointerType = 'touch') =>
      new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 7, pointerType, isPrimary: true, button: 0 })
    /** happy-dom rechnet kein Layout: jedes Ablageziel bekommt ein eigenes Rechteck, Ziel j liegt bei y = j·100 … j·100+50 */
    const layout = () => {
      const ts = [...document.querySelectorAll<HTMLElement>('[data-drop]')]
      ts.forEach((t, j) => { t.getBoundingClientRect = () => ({ left: 0, right: 500, top: j * 100, bottom: j * 100 + 50, x: 0, y: j * 100, width: 500, height: 50, toJSON: () => ({}) }) })
      return ts
    }
    const at = (target: Element) => 100 * layout().indexOf(target as HTMLElement) + 25
    /** Zieht `src` auf `target` (null: ins Leere) und prüft unterwegs die Markierungen */
    function drag(src: Element, target: (() => Element) | null, pointerType = 'touch') {
      act(() => { src.dispatchEvent(pe('pointerdown', 1000, 1000, pointerType)) })
      act(() => { src.dispatchEvent(pe('pointermove', 1000, 1004, pointerType)) }) // unter der Schwelle: noch Tippen
      expect(src.classList.contains('lifted')).toBe(false)
      act(() => { src.dispatchEvent(pe('pointermove', 1000, 1012, pointerType)) })
      expect(src.classList.contains('lifted')).toBe(true)
      const t = target?.()
      const y = t ? at(t) : 5000
      act(() => { src.dispatchEvent(pe('pointermove', 250, y, pointerType)) })
      if (t) { expect(t.classList.contains('dropover')).toBe(true); expect(document.querySelectorAll('.dropok').length).toBeGreaterThan(0) }
      act(() => { src.dispatchEvent(pe('pointerup', 250, y, pointerType)) })
      expect(document.querySelector('.lifted, .dropok')).toBeNull()
      expect((src as HTMLElement).style.transform).toBe('')
    }
    const setup = async (type: string) => {
      const C = new Content(await readCandidates(fsReader(root), ['sample'], '0.8.0'))
      const E = new Engine(C, new MemoryKV())
      mount(E)
      act(() => E.startShowcase(type))
      const S = E.session!
      return { S, p: (S.current as { p: LessonStep }).p }
    }

    it('buckets: Kacheln in die Eimer ziehen, zurück in den Vorrat, ins Leere ändert nichts', async () => {
      const { S, p } = await setup('buckets')
      const b = p.buckets!
      const bucket = (bid: string) => () => document.querySelectorAll('.bucket')[b.buckets.findIndex((x) => x.id === bid)]!
      const tile = (id: string) => byText('.bktile', b.items.find((x) => x.id === id)!.text)!
      const first = b.items[0]!
      // ins Leere: nichts passiert; Esc bricht ab, ohne die Session zu verlassen
      drag(tile(first.id), null)
      expect(S.bkPlace).toEqual({})
      act(() => { tile(first.id).dispatchEvent(pe('pointerdown', 0, 0)) })
      act(() => { tile(first.id).dispatchEvent(pe('pointermove', 0, 20)) })
      key('Escape')
      expect(document.querySelector('.lifted')).toBeNull()
      expect(document.querySelector('.session')).not.toBeNull()
      // falscher Eimer, dann zurück in den Vorrat (erscheint beim Ziehen auch, wenn er leer wäre)
      const other = b.buckets.find((x) => x.id !== first.bucket)!.id
      drag(tile(first.id), bucket(other))
      expect(S.bkPlace[first.id]).toBe(other)
      drag(tile(first.id), () => document.querySelector('.bkpool')!)
      expect(S.bkPlace[first.id]).toBeUndefined()
      // alles richtig hineinziehen (eine per Maus), prüfen
      for (const [i, it] of b.items.entries()) drag(tile(it.id), bucket(it.bucket), i === 0 ? 'mouse' : 'touch')
      expect(S.bkAvailable).toEqual([])
      key('Enter')
      expect(S.solved).toBe(true)
      expect(S.fails).toBe(0)
      // gelöst: nichts mehr ziehbar
      expect(document.querySelector('.dnd')).toBeNull()
    })

    it('buckets: kurzes Tippen bleibt Tippen', async () => {
      const { S, p } = await setup('buckets')
      const it0 = p.buckets!.items[0]!
      const t = byText('.bkpool .bktile', it0.text)!
      act(() => { t.dispatchEvent(pe('pointerdown', 10, 10)) })
      act(() => { t.dispatchEvent(pe('pointermove', 13, 12)) })
      act(() => { t.dispatchEvent(pe('pointerup', 13, 12)) })
      click(t)
      expect(S.bkSel).toBe(it0.id)
      expect(S.bkPlace).toEqual({})
    })

    it('sort: Einträge an ihren Platz ziehen', async () => {
      const { S, p } = await setup('sort')
      const want = p.sortItems!.map((x) => x.id)
      expect(S.sortOrder).not.toEqual(want)
      const li = (id: string) => document.querySelector(`.sortmain[data-id="${id}"]`)!.closest('li')!
      for (const [t, id] of want.entries()) {
        if (S.sortOrder[t] !== id) drag(li(id), () => li(S.sortOrder[t]!))
      }
      expect(S.sortOrder).toEqual(want)
      key('Enter')
      expect(S.sortSolved).toBe(true)
      expect(document.querySelector('.sortitem.dnd')).toBeNull()
    })

    it('sequence, fill und match: per Ziehen lösen', async () => {
      {
        const { S, p } = await setup('sequence')
        const q = p.sequence!
        const free = q.messages.filter((m) => !q.fixed.includes(m.id))
        // erst eine falsche auf Platz, dann über sie die richtige: die verdrängte geht zurück
        const slot = (i: number) => () => document.querySelectorAll('.seqbody .seqrow')[i]!
        const tile = (id: string) => byText('.seqtile', q.messages.find((m) => m.id === id)!.text)!
        const order = q.messages.map((m) => m.id)
        const firstFree = order.findIndex((id) => !q.fixed.includes(id))
        drag(tile(free[1]!.id), slot(firstFree))
        drag(tile(free[0]!.id), slot(firstFree))
        expect(S.seqSlots(p)[firstFree]).toBe(free[0]!.id)
        expect(S.seqAvailable).toContain(free[1]!.id)
        for (const m of free.slice(1)) drag(tile(m.id), slot(order.indexOf(m.id)))
        expect(S.seqSlots(p)).toEqual(order)
        key('Enter')
        expect(S.solved).toBe(true)
      }
      {
        const { S, p } = await setup('fill')
        const f = p.fill!
        const token = (t: string) => [...document.querySelectorAll('.token')].find((e) => e.textContent?.endsWith(t))!
        for (const [i, id] of fillIds(f.code).entries()) {
          drag(token(f.blanks.find((b) => b.id === id)!.answer), () => document.querySelectorAll('.blankbox')[i]!)
        }
        key('Enter')
        expect(S.solved).toBe(true)
      }
      {
        const { S, p } = await setup('match')
        const right = (id: string) => byText('.matchcol:last-child .mitem', p.pairs!.find((x) => x.id === id)!.right)!
        const left = (id: string) => byText('.matchcol:first-child .mitem', p.pairs!.find((x) => x.id === id)!.left)!
        for (const pr of p.pairs!) drag(right(pr.id), () => left(pr.id))
        expect(S.matchComplete).toBe(true)
        key('Enter')
        expect(S.matchSolved).toBe(true)
      }
    })
  })
})

