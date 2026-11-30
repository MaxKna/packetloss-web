// Tab „Heute“: oben, was als Nächstes dran ist, darunter der Tag als verzweigter Git-Graph (TodayView.swift)
import type { ComponentChildren, JSX } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Fmt } from '../kernel/content'
import { Engine, type TodayBranch, type TodayTask } from '../kernel/engine'
import { pathTint } from '../kernel/palette'
import { alpha, useE, useK, useTint } from './ctx'
import { Btn, Eyebrow, Hairline, Icon, Label2, MonoLink, Note, Panel, Week, sentence } from './bits'
import { TabPage } from './Page'

type Open = { branch: TodayBranch; task: TodayTask }

export function TodayView() {
  const E = useE()
  const B = E.todayPlan()
  const open: Open[] = B.flatMap((b) => b.tasks.filter((t) => !t.done && !t.locked).map((task) => ({ branch: b, task })))
  return (
    <TabPage class="today">
      <div class="split">
        <div class="split-main">
          <Header B={B} open={open.map((o) => o.task)} />
          {open[0] && <NextUp branch={open[0].branch} task={open[0].task} />}
          {B.length > 0 && (
            <div class="stack12">
              <Label2 text="Dein Tag" />
              <GitGraph />
              <div class="muted fs-foot mob">{newTodayText(E)}</div>
            </div>
          )}
          <Running />
          {E.prefs.demo && (
            <div class="row" style={{ gap: '12px', flexWrap: 'wrap' }}>
              <span class="muted fs-foot grow">Demo · simulierter Tag {E.day + 1}</span>
              <MonoLink text="Tag vorspulen →" onClick={() => E.advanceDay()} />
            </div>
          )}
        </div>
        <aside class="split-side desk" aria-label="Tagesstand">
          <DayGoal />
          <Upcoming />
        </aside>
      </div>
    </TabPage>
  )
}

/** Tagesbudget für neue Konzepte, dezent */
export function newTodayText(E: Engine): string {
  return E.prefs.demo ? `Neu heute: ${E.newToday} · Demo-Modus` : `Neu heute: ${E.newToday} von ${E.prefs.budget}`
}

/** Titel und eine Zeile Überblick */
function Header({ B, open }: { B: TodayBranch[]; open: TodayTask[] }) {
  const E = useE()
  const reviews = open.filter((t) => t.kind === 'review').length, lessons = open.length - reviews
  const parts: string[] = []
  if (reviews > 0) parts.push(reviews === 1 ? '1 Wiederholung' : `${reviews} Wiederholungen`)
  if (lessons > 0) parts.push(lessons === 1 ? '1 Lektion' : `${lessons} Lektionen`)
  const n = E.nextDueIn
  const line = B.length > 0 && open.length === 0 ? 'Alles erledigt. Bis morgen!'
    : parts.length > 0 ? `${parts.join(' und ')} offen`
      : n !== undefined ? `Nichts fällig. Nächste Wiederholung in ${Fmt.days(n)}.`
        : 'Starte einen Abschnitt im Tab Kurse.'
  return (
    <div class="stack6">
      <h1 class="h1">Heute</h1>
      <p class="lead">{line}</p>
    </div>
  )
}

/** Startet eine offene Aufgabe des Tages: Lektion oder die Wiederholungen ihres Lernpfads */
function startToday(E: Engine, t: TodayTask, b: TodayBranch) {
  if (t.kind === 'lesson') E.requestLesson(t.sec ?? 'bigo', t.i)
  else E.startSession('review', { pathId: b.path.id })
}

/** Die eine Hauptaktion der Startseite: die nächste offene Aufgabe */
function NextUp({ branch, task }: Open) {
  const E = useE(), tint = useTint()
  const c = tint(pathTint(branch.path.color))
  const reviews = branch.tasks.filter((t) => t.kind === 'review' && !t.done).length
  let title: string, meta: string, action: string
  if (task.kind === 'review') {
    title = reviews === 1 ? '1 Wiederholung' : `${reviews} Wiederholungen`
    meta = `${branch.path.short} · etwa ${Math.max(1, Math.floor((reviews * 20 + 30) / 60))} min`
    action = 'Wiederholen'
  } else {
    const s = E.C.section(task.sec ?? ''), i = task.i ?? 0, L = s.lessons[i]
    title = L?.t ?? s.name
    meta = `${s.name} · Lektion ${i + 1} · ${L?.min ?? 0} min`
    action = 'Lektion starten'
  }
  return (
    <section class="nextup" style={{ borderColor: alpha(c, 0.35) }} aria-label="Als Nächstes">
      <div class="stack4">
        <div class="fs-foot semi" style={{ color: c }}>Als Nächstes</div>
        <div class="fs-title semi nextup-t">{title}</div>
        <div class="fs-callout muted">{meta}</div>
        {task.note && <div class="fs-foot muted">{sentence(task.note)}</div>}
      </div>
      <Btn s={{ tint: c }} onClick={() => startToday(E, task, branch)}>{action}</Btn>
    </section>
  )
}

/** Seitenspalte am Desktop: Tagesziel, Streak und Tagesbudget */
function DayGoal() {
  const E = useE()
  const x = E.xpToday, goal = Engine.goal, st = E.shownStreak
  return (
    <Panel>
      <Eyebrow text="Tagesziel" />
      <div class="row base" style={{ gap: '6px' }}>
        <span class="mono tnum fs-lt" style={{ fontWeight: 500 }}>{Math.min(x, goal)}</span>
        <span class="muted fs-callout">von {goal} XP{x >= goal ? ' · geschafft ✓' : ''}</span>
      </div>
      <div class="goalbar wide" role="img" aria-label={`Tagesziel: ${x} von ${goal} XP`}><i style={{ width: `${Math.min(1, x / goal) * 100}%` }} /></div>
      <Week />
      <div class="muted fs-foot">
        Streak <b style={{ color: st > 0 ? 'var(--warn)' : 'var(--ink)' }}>{st} {st === 1 ? 'Tag' : 'Tage'}</b>
        {E.state.lastStreakDay === E.day ? ' · heute gezählt' : E.dueAtoms().length > 0 ? ` · noch ${E.dueAtoms().length} fällig` : ''}
      </div>
      <div class="muted fs-foot">{newTodayText(E)}</div>
    </Panel>
  )
}

/** Seitenspalte am Desktop: die nächsten Wiederholungen */
function Upcoming() {
  const E = useE()
  const ids = Object.keys(E.mem).filter((id) => E.C.atoms[id] !== undefined)
    .sort((a, b) => E.dueIn(a) - E.dueIn(b) || (E.R(a) ?? 0) - (E.R(b) ?? 0)).slice(0, 6)
  return (
    <div class="stack10">
      <Label2 text="Nächste Wiederholungen" />
      {ids.length === 0 ? <Note text="Noch nichts in der Wiederholung. Starte einen Abschnitt im Tab Kurse." /> : (
        <div class="col">
          {ids.map((id) => {
            const dn = E.dueIn(id), a = E.C.atom(id)
            return (
              <div key={id}>
                <div class="row base" style={{ gap: '10px', padding: '10px 0' }}>
                  <span class="grow col" style={{ gap: '1px', minWidth: 0 }}>
                    <span class="trunc fs-callout medium">{a.title}</span>
                    <span class="muted trunc fs-foot">{E.C.section(a.topic).name}</span>
                  </span>
                  {dn <= 0 ? <span class="duebadge">Fällig</span>
                    : <span class="muted nowrap fs-foot">in {Fmt.days(dn)}</span>}
                </div>
                <Hairline />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Laufende Abschnitte nur als kurze Links in den Tab „Kurse“. */
function Running() {
  const E = useE(), tint = useTint()
  const act = E.activeSections
  if (act.length === 0) return null
  return (
    <div class="stack12">
      <Label2 text="Laufende Abschnitte" />
      <div class="wrap">
        {act.map((sid) => {
          const P = E.homePathFor(sid)
          return (
            <button key={sid} type="button" class="chip"
              onClick={() => { E.coursesPath = [{ kind: 'path', id: P.id }, { kind: 'section', id: sid }]; E.setTab('courses'); window.scrollTo(0, 0) }}>
              <i style={{ width: '8px', height: '8px', borderRadius: '50%', flex: 'none', background: tint(pathTint(P.color)) }} />
              {E.C.section(sid).name}
            </button>
          )
        })}
      </div>
    </div>
  )
}

type Row = { t: 'start' } | { t: 'end' } | { t: 'task'; bi: number; task: TodayTask } | { t: 'merge'; bi: number }
  | { t: 'more'; bi: number; n: number }

/** So viele offene Wiederholungen je Branch zeigt der Graph einzeln */
export const maxReviews = 3
const LW = 20, X0 = 10

/** Schriftgröße des Browsers relativ zu 16 px */
function fontScale(): number {
  const fs = typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(document.documentElement).fontSize) : 16
  return Math.max(1, (Number.isFinite(fs) ? fs : 16) / 16)
}

function GitGraph() {
  const E = useE(), tint = useTint(), k = useK()
  // Zeilenhöhe wächst mit der Schriftgröße (wie @ScaledMetric). Bei großer Schrift brechen Zeilen um statt abzuschneiden;
  // die Punkte sitzen dann auf der gemessenen Mitte jeder Zeile.
  const scale = fontScale(), big = scale > 1.2
  const H = Math.round(62 * scale)
  const rowsEl = useRef<HTMLDivElement>(null)
  const [mids, setMids] = useState<number[] | null>(null)
  useLayoutEffect(() => {
    const el = rowsEl.current
    if (!el) return
    const measure = () => {
      const kids = [...el.children] as HTMLElement[]
      const v = el.offsetHeight > 0 ? kids.map((c) => c.offsetTop + c.offsetHeight / 2) : null
      setMids((p) => (v === null ? null : p && p.length === v.length && p.every((x, i) => Math.abs(x - v[i]!) < 0.5) ? p : v))
    }
    measure()
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  })
  const B = E.todayPlan()
  const rows: Row[] = [{ t: 'start' }]
  B.forEach((b, bi) => {
    // Erledigtes und Lektionen einzeln, offene Wiederholungen nur die ersten paar
    const hidden = Math.max(0, b.tasks.filter((t) => t.kind === 'review' && !t.done).length - maxReviews)
    let shown = 0
    for (const task of b.tasks) {
      if (task.kind === 'review' && !task.done) {
        shown += 1
        if (shown > maxReviews) continue
        rows.push({ t: 'task', bi, task })
        if (shown === maxReviews && hidden > 0) rows.push({ t: 'more', bi, n: hidden })
      } else rows.push({ t: 'task', bi, task })
    }
    rows.push({ t: 'merge', bi })
  })
  rows.push({ t: 'end' })
  const openTotal = B.reduce((a, b) => a + b.open, 0)
  const allDone = B.length > 0 && openTotal === 0
  const gw = X0 * 2 + B.length * LW + 6
  const firstOpen = rows.findIndex((r) => r.t === 'task' && !r.task.done && !r.task.locked)
  const pc = (b: TodayBranch) => tint(pathTint(b.path.color))

  // MARK: Zeichnung
  const x = (l: number) => X0 + l * LW
  const y = (r: number) => mids?.[r] ?? r * H + H / 2
  const totalH = mids && rowsEl.current ? rowsEl.current.offsetHeight : rows.length * H
  const g: JSX.Element[] = []
  const dot = (cx: number, cy: number, c: string, fill: boolean, r = 4.5, dash = false) =>
    g.push(<circle cx={cx} cy={cy} r={r} fill={fill ? c : k.bg} stroke={c} stroke-width={2} stroke-dasharray={dash ? '2 2' : undefined} />)
  g.push(<line x1={x(0)} y1={y(0)} x2={x(0)} y2={y(rows.length - 1)} stroke={k.line2} stroke-width={2} />)
  B.forEach((b, bi) => {
    const xb = x(bi + 1), y0 = y(0)
    const ym = y(rows.findIndex((r) => r.t === 'merge' && r.bi === bi))
    const d = `M${x(0)} ${y0} C${x(0)} ${y0 + H * 0.45} ${xb} ${y0 + H * 0.15} ${xb} ${y0 + H * 0.6} L${xb} ${ym - H * 0.6} C${xb} ${ym - H * 0.15} ${x(0)} ${ym - H * 0.45} ${x(0)} ${ym}`
    g.push(<path d={d} fill="none" stroke={alpha(pc(b), b.done ? 1 : 0.55)} stroke-width={2} />)
  })
  rows.forEach((r, ri) => {
    const cy = y(ri)
    switch (r.t) {
      case 'start': dot(x(0), cy, k.ink, true, 5); break
      case 'end': dot(x(0), cy, k.ink, allDone, 5, !allDone && B.length > 0); break
      case 'merge':
        if (B[r.bi]!.done) { dot(x(0), cy, k.ink, false, 6); g.push(<circle cx={x(0)} cy={cy} r={2.5} fill={k.ink} />) }
        else dot(x(0), cy, k.faint, false, 6, true)
        break
      case 'more': {
        const c = pc(B[r.bi]!), cx = x(r.bi + 1)
        for (const o of [-6, 0, 6]) g.push(<circle cx={cx} cy={cy + o} r={1.5} fill={c} />)
        break
      }
      case 'task': {
        const c = pc(B[r.bi]!), cx = x(r.bi + 1)
        if (ri === firstOpen) g.push(<circle cx={cx} cy={cy} r={9} fill={alpha(c, 0.18)} />)
        if (r.task.locked) dot(cx, cy, k.faint, false, 4.5, true); else dot(cx, cy, c, r.task.done)
      }
    }
  })

  // MARK: Zeilen
  const refText = (s: string, c: string) => <span class="ref" style={{ color: c, background: alpha(c, 0.1) }}>{s}</span>
  const line = (title: ComponentChildren, meta: string, status?: JSX.Element | null, dim = false) => (
    <div class="r" style={big ? { minHeight: `${H}px` } : { height: `${H}px` }}>
      <div class="grow col" style={{ gap: '3px', minWidth: 0 }}>
        <div class={big ? 't' : 't trunc'} style={{ color: dim ? 'var(--muted)' : 'var(--ink)' }}>{title}</div>
        <div class={big ? 'm' : 'm trunc'}>{meta}</div>
      </div>
      {status && <span class="st">{status}</span>}
    </div>
  )
  const check = <span class="okc">✓</span>
  const chev = (c: string) => <span style={{ color: c }}>{Icon.chevronRight()}</span>

  const describe = (t: TodayTask): [string, string] => {
    const C = E.C
    if (t.kind === 'review' && t.atom !== undefined) {
      const atom = C.atom(t.atom)
      return [atom.title, `Wiederholung · ${C.section(atom.topic).name}`]
    }
    const s = C.section(t.sec ?? ''), i = t.i ?? 0, L = s.lessons[i] ?? { t: undefined, k: '', min: 0 }
    const note = t.note !== undefined ? sentence(t.note) : undefined
    return [L.t ?? 'In Arbeit', t.locked ? `Lektion ${i + 1} · ${note ?? ''}` : `Lektion ${i + 1} · ${s.name} · ${note ?? `${L.min} min`}`]
  }

  const rowView = (r: Row, ri: number) => {
    switch (r.t) {
      case 'start':
        return line(<>{refText('main', k.ink)} Tag {E.day + 1}</>,
          B.length === 0 ? 'Nichts zu tun' : `${B.length} ${B.length > 1 ? 'Branches' : 'Branch'} · ${openTotal} offen`)
      case 'end':
        if (allDone) {
          return line(`Tag ${E.day + 1} abgeschlossen`,
            'Alles gemerged' + (E.state.lastStreakDay === E.day ? ` · Streak ${E.state.streak} Tage` : ''), check)
        }
        if (B.length === 0) {
          const n = E.nextDueIn
          return line('Nichts fällig', n !== undefined ? `Nächste Wiederholung in ${Fmt.days(n)}` : 'Starte einen Abschnitt im Tab Kurse')
        }
        return line(<span class="mono">HEAD</span>, `Noch ${openTotal} ${openTotal > 1 ? 'Commits' : 'Commit'} bis zum Merge`)
      case 'merge': {
        const b = B[r.bi]!, c = pc(b)
        return line(<span class="mono">merge {refText(b.path.short.toLowerCase(), c)} → main</span>,
          b.done ? 'Zusammengeführt' : `Wartet auf ${b.open} ${b.open > 1 ? 'Commits' : 'Commit'}`, b.done ? check : null, b.done)
      }
      case 'more': {
        const b = B[r.bi]!
        return (
          <button type="button" style={{ width: '100%' }} onClick={() => E.startSession('review', { pathId: b.path.id })}>
            {line(r.n === 1 ? '1 weitere Wiederholung' : `${r.n} weitere Wiederholungen`, 'Kommen alle mit „Wiederholen“ dran', chev('var(--muted)'), true)}
          </button>
        )
      }
      case 'task': {
        const b = B[r.bi]!, c = pc(b), t = r.task
        const [title, meta] = describe(t)
        if (t.done || t.locked) {
          return line(title, meta, t.done ? (t.ok === false ? <span class="badc">✗</span> : check) : null, true)
        }
        return (
          <button type="button" style={{ width: '100%' }} onClick={() => startToday(E, t, b)}>
            {line(title, meta, chev(ri === firstOpen ? c : 'var(--muted)'))}
          </button>
        )
      }
    }
  }

  return (
    <div class={big ? 'git big' : 'git'}>
      <svg width={gw} height={totalH} style={{ flex: 'none' }} aria-hidden="true">{g}</svg>
      <div class="rows" ref={rowsEl}>{rows.map((r, ri) => <div key={ri}>{rowView(r, ri)}</div>)}</div>
    </div>
  )
}
