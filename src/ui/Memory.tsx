// Tab „Gedächtnis“: Aktivitätsraster, Vergessenskurve, R/Stufe/Fälligkeit pro Atom (MemoryView.swift)
import { Engine } from '../kernel/engine'
import { useE, useK } from './ctx'
import { Eyebrow, Hairline, Label2, Note, Panel, RBar } from './bits'
import { TabPage } from './Page'

export function MemoryView() {
  const E = useE()
  const groups = E.C.sectionOrder.filter((s) => E.state.courses[s] !== undefined && E.C.atomsOf(s).length > 0)
  return (
    <TabPage class="memory">
      <div class="stack6">
        <Eyebrow text={`${Object.keys(E.mem).length} konzepte in der wiederholung`} />
        <h1 class="h1">Gedächtnis</h1>
      </div>
      <div class="pair">
        <div class="stack10">
          <Label2 text="aktivität · 12 wochen" />
          <Heatmap />
        </div>
        <Panel>
          <ForgettingCurve />
          <div class="legend">
            <span><i style={{ width: '14px', height: '2px', background: 'var(--accent)' }} />mit wiederholung</span>
            <span><i style={{ width: '14px', height: '2px', background: 'var(--bad)' }} />ohne</span>
            <span><i style={{ width: '14px', height: 0, borderTop: '1px dashed var(--line2)' }} />schwelle 90%</span>
          </div>
          <Note text="R ist die geschätzte Chance, dass du ein Konzept gerade noch weißt. Fällt R auf 90 %, kommt es wieder dran. Jede richtige Antwort verlängert den Abstand etwa um den Faktor 2,5. Die Stufen 1 bis 6 stehen für 1 Tag bis 6 Monate. Wer Stufe 6 besteht, hat das Konzept im Langzeitgedächtnis." />
        </Panel>
      </div>
      {groups.length > 0 && (
        <div class="groups">
          {groups.map((sid) => (
            <div key={sid} class="col">
              <Label2 text={E.C.section(sid).name.toLowerCase() + (sid === 'bigo' ? ' · lektion 01' : '')} />
              {E.C.atomsOf(sid).map((aid) => <div key={aid}><AtomRow aid={aid} /><Hairline /></div>)}
            </div>
          ))}
        </div>
      )}
      <Note text="Dein Fortschritt wird nur in diesem Browser gespeichert. Sichern kannst du ihn in den Einstellungen als Datei." />
    </TabPage>
  )
}

function AtomRow({ aid }: { aid: string }) {
  const E = useE()
  const a = E.C.atom(aid), m = E.mem[aid]
  if (!m) {
    return (
      <div class="row" style={{ padding: '12px 0' }}>
        <span class="grow muted" style={{ fontSize: '14.5px', fontWeight: 500 }}>{a.title}</span>
        <span class="mono muted" style={{ fontSize: '12px' }}>ungelernt</span>
      </div>
    )
  }
  const r = E.R(aid) ?? 0, dn = E.dueIn(aid)
  return (
    <div class="stack6" style={{ padding: '12px 0' }}>
      <div class="row base" style={{ gap: '12px' }}>
        <span class="grow" style={{ fontSize: '14.5px', fontWeight: 500 }}>{a.title}</span>
        <span class="mono nowrap" style={{ fontSize: '12px', color: dn <= 0 ? 'var(--bad)' : 'var(--muted)' }}>{dn <= 0 ? 'fällig' : `in ${dn} d`}</span>
      </div>
      <RBar r={r} />
      <div class="row mono faint" style={{ gap: '16px', fontSize: '11.5px' }}>
        <span>R {Math.round(r * 100)}%</span>
        <span>stufe {Engine.stage(m)}/6</span>
        <span>{m.reps}× geübt</span>
      </div>
    </div>
  )
}

/** 12 Wochen × 7 Tage, Spalten = Wochen */
function Heatmap() {
  const E = useE()
  const on = new Set(E.state.streakHistory), today = E.day
  return (
    <div class="heat" role="img" aria-label={`Lerntage der letzten 12 Wochen: ${[...on].filter((d) => d > today - 84).length}`}>
      {Array.from({ length: 84 }, (_, k) => {
        const row = Math.floor(k / 12), col = k % 12
        const d = today - 83 + col * 7 + row
        return <i key={k} class={(on.has(d) ? 'on' : '') + (d === today ? ' today' : '')} />
      })}
    </div>
  )
}

/** Vergessenskurve mit und ohne Wiederholung über 30 Tage */
function ForgettingCurve() {
  const k = useK()
  const W = 320, H = 150, L = 34, B = 18, T = 6, R = 6
  const px = (d: number) => L + (d / 30) * (W - L - R)
  const py = (r: number) => T + (1 - r) * (H - T - B)
  const rev = [0, 2, 7, 18], sv = [2, 5, 12.5, 31]
  const segs: string[] = []
  for (let s = 0; s < rev.length; s++) {
    const a = rev[s]!, b = rev[s + 1] ?? 30
    let d = ''
    for (let x = a; x <= b + 1e-9; x += 0.25) d += `${d ? 'L' : 'M'}${px(x).toFixed(1)} ${py(Math.pow(0.9, (x - a) / sv[s]!)).toFixed(1)}`
    segs.push(d)
  }
  let ohne = ''
  for (let x = 0; x <= 30 + 1e-9; x += 0.25) ohne += `${ohne ? 'L' : 'M'}${px(x).toFixed(1)} ${py(Math.pow(0.9, x / 2)).toFixed(1)}`
  const label = { 'font-family': 'var(--mono), monospace', 'font-size': 10, fill: k.faint } as const
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="Vergessenskurve mit und ohne Wiederholung über 30 Tage">
      {[0, 0.5, 0.9, 1].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} stroke={k.line} stroke-width={1} />
          <text x={L - 6} y={py(v)} text-anchor="end" dominant-baseline="central" {...label}>{Math.round(v * 100)}%</text>
        </g>
      ))}
      {[0, 10, 20, 30].map((v) => (
        <text key={v} x={px(v)} y={H - 4} text-anchor={v === 30 ? 'end' : 'middle'} {...label}>{v === 30 ? '30 d' : v}</text>
      ))}
      <line x1={L} x2={W - R} y1={py(0.9)} y2={py(0.9)} stroke={k.line2} stroke-width={1} stroke-dasharray="3 3" />
      <path d={ohne} fill="none" stroke={k.bad} stroke-opacity={0.7} stroke-width={1.5} />
      {segs.map((d, i) => <path key={i} d={d} fill="none" stroke={k.accent} stroke-width={2} stroke-linejoin="round" />)}
      {[2, 7, 18].map((d) => <circle key={d} cx={px(d)} cy={py(1)} r={2.5} fill={k.accent} />)}
    </svg>
  )
}
