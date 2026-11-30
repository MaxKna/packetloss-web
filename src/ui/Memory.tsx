// Tab „Gedächtnis“: Überblick in Zahlen, Aktivität, Konzepte je Abschnitt eingeklappt (MemoryView.swift)
import { useState } from 'preact/hooks'
import { Engine } from '../kernel/engine'
import { useE, useK } from './ctx'
import { Hairline, Icon, Label2, Note, RBar } from './bits'
import { TabPage } from './Page'

export function MemoryView() {
  const E = useE()
  const [how, setHow] = useState(false)
  const groups = E.C.sectionOrder.filter((s) => E.state.courses[s] !== undefined && E.C.atomsOf(s).length > 0)
  const due = E.dueAtoms().length
  const safe = Object.values(E.mem).filter((m) => Engine.stage(m) >= 5).length
  return (
    <TabPage class="memory">
      <h1 class="h1">Gedächtnis</h1>
      <div class="stats3">
        <Stat value={due} label="Fällig heute" color={due > 0 ? 'var(--bad)' : undefined} />
        <Stat value={Object.keys(E.mem).length} label="In Wiederholung" />
        <Stat value={safe} label="Sicher gelernt" color={safe > 0 ? 'var(--ok)' : undefined} />
      </div>
      <div class="stack12">
        <div class="sechead">
          <Label2 text="Aktivität" />
          <span class="muted fs-foot">Letzte 12 Wochen</span>
        </div>
        <Heatmap />
      </div>
      {groups.length > 0 && (
        <div class="col">
          <Label2 text="Konzepte" />
          <div class="col" style={{ paddingTop: '4px' }}>
            {groups.map((sid) => <SectionAtoms key={sid} sid={sid} />)}
          </div>
        </div>
      )}
      <div class="col">
        <button type="button" class="disc" aria-expanded={how} aria-controls="mem-how" onClick={() => setHow(!how)}>
          <span class="grow fs-body medium">Wie funktioniert das?</span>
          <span class="chev">{Icon.chevronRight()}</span>
        </button>
        {how && (
          <div class="howto" id="mem-how">
            <ForgettingCurve />
            <div class="legend">
              <span><i style={{ width: '14px', height: '2px', background: 'var(--accent)' }} />Mit Wiederholung</span>
              <span><i style={{ width: '14px', height: '2px', background: 'var(--bad)' }} />Ohne</span>
              <span><i style={{ width: '14px', height: 0, borderTop: '1px dashed var(--line2)' }} />Schwelle 90 %</span>
            </div>
            <p class="fs-callout ink2" style={{ margin: 0 }}>
              Der Balken zeigt, wie sicher du ein Konzept gerade noch weißt. Fällt das unter 90 %, kommt es wieder dran.
              Jede richtige Antwort verlängert den Abstand etwa um das 2,5-Fache, von einem Tag bis zu sechs Monaten.
              Ab drei Wochen Abstand gilt ein Konzept als sicher gelernt.
            </p>
          </div>
        )}
      </div>
      <Note text={E.C.sources.some((s) => s.isSample)
        ? 'Beispielinhalt: Die App zeigt gerade nur ein kleines Beispielpaket. Dein Fortschritt wird nur in diesem Browser gespeichert.'
        : 'Dein Fortschritt wird nur in diesem Browser gespeichert. Sichern kannst du ihn in den Einstellungen als Datei.'} />
    </TabPage>
  )
}

/** Große Zahl mit Beschriftung */
function Stat({ value, label, color }: { value: number; label: string; color?: string }) {
  return (
    <div class="stat">
      <span class="v" style={color ? { color } : undefined}>{value}</span>
      <span class="l">{label}</span>
    </div>
  )
}

const DueBadge = ({ text }: { text: string }) => <span class="duebadge">{text}</span>

/** Konzepte eines Abschnitts, eingeklappt mit Anzahl und fälligen */
function SectionAtoms({ sid }: { sid: string }) {
  const E = useE()
  const [open, setOpen] = useState(false)
  const atoms = E.C.atomsOf(sid)
  const due = atoms.filter((a) => E.isDue(a)).length
  const name = E.C.section(sid).name
  const id = `mem-${sid}`
  return (
    <div class="col">
      <button type="button" class="disc" style={{ padding: '10px 0' }} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        aria-label={`${name}, ${atoms.length === 1 ? '1 Konzept' : `${atoms.length} Konzepte`}${due > 0 ? `, ${due} fällig` : ''}`}>
        <span class="grow col" style={{ gap: '2px', minWidth: 0 }}>
          <span class="fs-body medium">{name}</span>
          <span class="muted fs-foot">{atoms.length === 1 ? '1 Konzept' : `${atoms.length} Konzepte`}</span>
        </span>
        {due > 0 && <DueBadge text={`${due} fällig`} />}
        <span class="chev">{Icon.chevronRight()}</span>
      </button>
      {open && <div class="col" id={id} style={{ paddingBottom: '6px' }}>{atoms.map((aid) => <AtomRow key={aid} aid={aid} />)}</div>}
      <Hairline />
    </div>
  )
}

/** Ein Konzept: Titel, Fälligkeit, Erinnerungsbalken. Antippen zeigt Stufe und Übungen. */
function AtomRow({ aid }: { aid: string }) {
  const E = useE()
  const [details, setDetails] = useState(false)
  const a = E.C.atom(aid), m = E.mem[aid]
  if (!m) {
    return (
      <div class="row base" style={{ gap: '12px', padding: '12px 0' }}>
        <span class="grow muted fs-body">{a.title}</span>
        <span class="muted fs-foot nowrap">Noch nicht gelernt</span>
      </div>
    )
  }
  const r = E.R(aid) ?? 0, dn = E.dueIn(aid), pct = Math.round(r * 100), stage = Engine.stage(m)
  return (
    <button type="button" class="atomrow" aria-expanded={details} onClick={() => setDetails(!details)}
      aria-label={`${a.title}, ${dn <= 0 ? 'fällig' : `fällig in ${dn} ${dn === 1 ? 'Tag' : 'Tagen'}`}, Erinnerung ${pct} Prozent, Stufe ${stage} von 6, ${m.reps} mal geübt`}>
      <span class="row base" style={{ gap: '12px', width: '100%' }}>
        <span class="grow fs-body">{a.title}</span>
        {dn <= 0 ? <DueBadge text="Fällig" /> : <span class="muted fs-foot nowrap">{dn === 1 ? 'in 1 Tag' : `in ${dn} Tagen`}</span>}
      </span>
      <span style={{ width: '100%' }}><RBar r={r} /></span>
      {details && <span class="muted fs-foot">Erinnerung {pct} % · Stufe {stage} von 6 · {m.reps}× geübt</span>}
    </button>
  )
}

/** 12 Wochen × 7 Tage, Spalten = Wochen; kleine Kästchen statt seitenbreiter Fläche */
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
  const W = 320, H = 160, L = 38, B = 20, T = 8, R = 8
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
  // Beschriftung in der Zeichnung: feste Geometrie, aber nicht kleiner als 11
  const label = { 'font-family': 'var(--mono), monospace', 'font-size': 11, fill: k.muted } as const
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: '520px', height: 'auto' }} role="img" aria-label="Vergessenskurve mit und ohne Wiederholung über 30 Tage">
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
