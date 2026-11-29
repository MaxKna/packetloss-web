// Tab „Heute“: nur, was heute zu tun ist, als verzweigter Git-Graph (TodayView.swift)
import type { ComponentChildren, JSX } from 'preact'
import { Fmt } from '../kernel/content'
import type { TodayBranch, TodayTask } from '../kernel/engine'
import { pathTint } from '../kernel/palette'
import { alpha, useE, useK, useTint } from './ctx'
import { Label2, MonoLink } from './bits'
import { TabPage } from './Page'

export function TodayView() {
  const E = useE()
  return (
    <TabPage>
      <div class="stack10">
        <Label2 text="heute · git log --graph" />
        <GitGraph />
      </div>
      <Running />
      <div class="row">
        <span class="mono grow" style={{ fontSize: '11.5px' }}>
          <span class="faint">demo · simulierter </span><span class="muted" style={{ fontWeight: 500 }}>tag {E.day + 1}</span>
        </span>
        <MonoLink text="tag vorspulen →" onClick={() => E.advanceDay()} />
      </div>
    </TabPage>
  )
}

/** Laufende Abschnitte nur als kurze Links in den Tab „Kurse“. */
function Running() {
  const E = useE(), tint = useTint()
  const act = E.activeSections
  if (act.length === 0) return null
  return (
    <div class="stack10">
      <Label2 text="laufend" />
      <div class="wrap">
        {act.map((sid) => {
          const P = E.homePathFor(sid)
          return (
            <button key={sid} type="button" class="chip"
              onClick={() => { E.coursesPath = [{ kind: 'path', id: P.id }, { kind: 'section', id: sid }]; E.setTab('courses'); window.scrollTo(0, 0) }}>
              <i style={{ width: '6px', height: '6px', borderRadius: '50%', background: tint(pathTint(P.color)) }} />
              {E.C.section(sid).name} →
            </button>
          )
        })}
      </div>
    </div>
  )
}

type Row = { t: 'start' } | { t: 'end' } | { t: 'task'; bi: number; task: TodayTask } | { t: 'merge'; bi: number }

const H = 52, LW = 18, X0 = 10

function GitGraph() {
  const E = useE(), tint = useTint(), k = useK()
  const B = E.todayPlan()
  const rows: Row[] = [{ t: 'start' }]
  B.forEach((b, bi) => { for (const task of b.tasks) rows.push({ t: 'task', bi, task }); rows.push({ t: 'merge', bi }) })
  rows.push({ t: 'end' })
  const openTotal = B.reduce((a, b) => a + b.open, 0)
  const allDone = B.length > 0 && openTotal === 0
  const gw = X0 * 2 + B.length * LW + 6
  const firstOpen = rows.findIndex((r) => r.t === 'task' && !r.task.done && !r.task.locked)
  const pc = (b: TodayBranch) => tint(pathTint(b.path.color))

  // MARK: Zeichnung
  const x = (l: number) => X0 + l * LW
  const y = (r: number) => r * H + H / 2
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
      case 'task': {
        const c = pc(B[r.bi]!), cx = x(r.bi + 1)
        if (ri === firstOpen) g.push(<circle cx={cx} cy={cy} r={9} fill={alpha(c, 0.18)} />)
        if (r.task.locked) dot(cx, cy, k.faint, false, 4.5, true); else dot(cx, cy, c, r.task.done)
      }
    }
  })

  // MARK: Zeilen
  const refText = (s: string, c: string) => <span class="ref" style={{ color: c, background: alpha(c, 0.1) }}>{s}</span>
  const line = (title: ComponentChildren, meta: string, status?: JSX.Element | null, dim = false, faint = false) => (
    <div class="r">
      <div class="grow col" style={{ gap: '1px' }}>
        <div class="t trunc" style={{ color: faint ? 'var(--faint)' : dim ? 'var(--muted)' : 'var(--ink)' }}>{title}</div>
        <div class="m trunc">{meta}</div>
      </div>
      {status && <span class="mono" style={{ fontSize: '12px' }}>{status}</span>}
    </div>
  )
  const check = <span class="okc">✓</span>

  const describe = (t: TodayTask): [string, string] => {
    const C = E.C
    if (t.kind === 'review' && t.atom !== undefined) {
      const atom = C.atom(t.atom)
      return [atom.title, `wiederholung · ${C.section(atom.topic).name.toLowerCase()} · ~20 s`]
    }
    const s = C.section(t.sec ?? ''), L = s.lessons[t.i ?? 0] ?? { t: undefined, k: '', min: 0 }
    return [`${Fmt.pad((t.i ?? 0) + 1)} · ${L.t ?? 'In Arbeit'}`,
      t.locked ? `lektion · ${t.note ?? ''}` : `lektion · ${s.name.toLowerCase()} · ${L.min} min`]
  }

  const rowView = (r: Row, ri: number) => {
    switch (r.t) {
      case 'start':
        return line(<>{refText('main', k.ink)} Tag {E.day + 1}</>,
          B.length === 0 ? 'nichts zu tun' : `${B.length} branch${B.length > 1 ? 'es' : ''} · ${openTotal} offen`)
      case 'end':
        if (allDone) {
          return line(`Tag ${E.day + 1} abgeschlossen`,
            'alles gemerged' + (E.state.lastStreakDay === E.day ? ` · streak ${E.state.streak} d` : ''), check)
        }
        if (B.length === 0) {
          const n = E.nextDueIn
          return line('Nichts fällig', n !== undefined ? `nächste wiederholung in ${Fmt.days(n)}` : 'starte einen abschnitt im tab kurse')
        }
        return line(<span class="mono" style={{ fontSize: '13px' }}>HEAD</span>, `noch ${openTotal} commit${openTotal > 1 ? 's' : ''} bis zum merge`)
      case 'merge': {
        const b = B[r.bi]!, c = pc(b)
        return line(<span class="mono" style={{ fontSize: '13px' }}>merge {refText(b.path.short.toLowerCase(), c)} → main</span>,
          b.done ? 'zusammengeführt' : `wartet auf ${b.open} commit${b.open > 1 ? 's' : ''}`, b.done ? check : null, b.done)
      }
      case 'task': {
        const b = B[r.bi]!, c = pc(b), t = r.task
        const [title, meta] = describe(t)
        if (t.done || t.locked) {
          return line(title, meta, t.done ? (t.ok === false ? <span class="badc">✗</span> : check) : null, t.done, t.locked)
        }
        return (
          <button type="button" style={{ width: '100%' }} onClick={() => {
            if (t.kind === 'lesson') E.startSection('lesson', t.sec ?? 'bigo', t.i)
            else E.startSession('review', { pathId: b.path.id })
          }}>
            {line(title, meta, <span style={{ color: c }}>{ri === firstOpen ? 'weiter →' : '→'}</span>)}
          </button>
        )
      }
    }
  }

  return (
    <div class="git">
      <svg width={gw} height={rows.length * H} style={{ flex: 'none' }} aria-hidden="true">{g}</svg>
      <div class="rows">{rows.map((r, ri) => <div key={ri}>{rowView(r, ri)}</div>)}</div>
    </div>
  )
}
