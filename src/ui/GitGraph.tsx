// Schritt „gitgraph“ ab App 0.7.0: Commits als Punkte auf Spuren, Branch-Etiketten, HEAD.
// Mit Optionen eine Vorhersage (welcher Graph entsteht?), ohne Optionen „Ausführen“ von before nach after.
import type { GitGraph, LessonStep } from '../kernel/content'
import type { SessionModel } from '../kernel/session'
import { gitLayout } from '../kernel/steps'
import { useK } from './ctx'
import { Header, Solved } from './Steps'

const R = 12, MINCOL = 50, PILL_H = 16, PILL_GAP = 3, MSG_H = 14, LANE_GAP = 12, PAD = 8
/** Ungefähre Breite eines Texts in IBM Plex Mono (0,6 em je Zeichen) */
const textW = (s: string, size: number) => [...s].length * size * 0.6
const pillW = (s: string) => textW(s, 10.5) + 10

/** Farbe einer Spur: erste in der Farbe des Pfads, dann die Paarfarben aus „match“ */
const LANE_HUES = ['var(--warn)', 'var(--pair5)', 'var(--pair4)', 'var(--pair6)', 'var(--ink2)']

export interface GraphGeom {
  w: number; h: number; labelW: number
  x: Record<string, number>; y: number[]
}

/** Maße des Graphen: Spalten weichen Beschriftungen auf derselben Spur aus, Spuren wachsen mit ihren Etiketten */
export function graphGeom(g: GitGraph): GraphGeom & { layout: ReturnType<typeof gitLayout>; pills: Record<string, string[]> } {
  const L = gitLayout(g)
  const pills: Record<string, string[]> = {}
  for (const c of g.commits) {
    const names = (L.refsAt[c.id] ?? []).map((n) => (!L.detached && n === g.head ? `HEAD → ${n}` : n))
    if (L.detached && L.headAt === c.id) names.unshift('HEAD')
    pills[c.id] = names
  }
  const labelW = Math.max(...L.lanes.map((l) => textW(l, 11))) + 14
  const half = (id: string) => Math.max(R, ...pills[id]!.map((p) => pillW(p) / 2), ...(g.commits.find((c) => c.id === id)?.msg ? [textW(g.commits.find((c) => c.id === id)!.msg!, 9.5) / 2] : []))
  const x: Record<string, number> = {}
  let prev: number | undefined
  g.commits.forEach((c, i) => {
    let cx = prev === undefined ? labelW + Math.max(R, half(c.id)) + 4 : prev + MINCOL
    for (const d of g.commits.slice(0, i)) if (d.lane === c.lane) cx = Math.max(cx, x[d.id]! + half(d.id) + half(c.id) + 8)
    x[c.id] = cx; prev = cx
  })
  const y: number[] = []
  let cursor = PAD
  L.lanes.forEach((lane) => {
    const cs = g.commits.filter((c) => c.lane === lane)
    const above = Math.max(0, ...cs.map((c) => pills[c.id]!.length))
    const msg = cs.some((c) => c.msg)
    cursor += above * (PILL_H + PILL_GAP)
    y.push(cursor + R)
    cursor += 2 * R + (msg ? MSG_H : 0) + LANE_GAP
  })
  const w = Math.max(...g.commits.map((c) => x[c.id]! + half(c.id))) + PAD
  return { w, h: cursor - LANE_GAP + PAD, labelW, x, y, layout: L, pills }
}

/** Zeichnet einen Graphen. `fit`: skaliert auf die Breite (Optionskarten), sonst natürliche Größe (scrollbar). */
export function GraphSvg({ g, color, fit, label }: { g: GitGraph; color: string; fit?: boolean; label: string }) {
  const k = useK()
  const G = graphGeom(g)
  const L = G.layout
  const laneColor = (i: number) => (i === 0 ? color : LANE_HUES[(i - 1) % LANE_HUES.length]!)
  const pos = (id: string) => ({ x: G.x[id]!, y: G.y[L.pos[id]!.y]! })
  const desc = g.commits.map((c) => `${c.id} auf ${c.lane}${c.parents.length ? `, Eltern ${c.parents.join(' und ')}` : ''}${G.pills[c.id]!.length ? `, ${G.pills[c.id]!.join(', ')}` : ''}`).join('; ')
  return (
    <svg class="gitsvg" viewBox={`0 0 ${G.w} ${G.h}`} width={fit ? '100%' : G.w} height={fit ? undefined : G.h}
      style={fit ? { maxWidth: `${G.w}px`, height: 'auto' } : undefined} role="img" aria-label={`${label}: ${desc}`}>
      {L.lanes.map((lane, i) => (
        <g key={lane}>
          <line x1={G.labelW - 4} x2={G.w - PAD} y1={G.y[i]} y2={G.y[i]} stroke={k.line} stroke-width={1} stroke-dasharray="2 4" />
          <text x={4} y={G.y[i]! + 4} font-family="var(--mono)" font-size="11" fill={laneColor(i)} font-weight="600">{lane}</text>
        </g>
      ))}
      {L.edges.map((e, i) => {
        const a = pos(e.from), b = pos(e.to)
        const c = laneColor(L.pos[e.to]!.y === L.pos[e.from]!.y ? L.pos[e.to]!.y : Math.max(L.pos[e.to]!.y, L.pos[e.from]!.y))
        const d = a.y === b.y ? `M${a.x} ${a.y}L${b.x} ${b.y}`
          : `M${a.x} ${a.y}C${a.x + (b.x - a.x) * 0.6} ${a.y} ${b.x - (b.x - a.x) * 0.6} ${b.y} ${b.x} ${b.y}`
        return <path key={i} d={d} fill="none" stroke={c} stroke-width={2} />
      })}
      {g.commits.map((c) => {
        const p = pos(c.id), lane = L.pos[c.id]!.y
        return (
          <g key={c.id}>
            <circle cx={p.x} cy={p.y} r={R} fill={k.surface} stroke={laneColor(lane)} stroke-width={2.2} />
            <text x={p.x} y={p.y + 3.8} text-anchor="middle" font-family="var(--mono)" font-size={c.id.length > 2 ? 9 : 11} font-weight="600" fill={k.ink}>{c.id}</text>
            {c.msg && <text x={p.x} y={p.y + R + 11} text-anchor="middle" font-family="var(--mono)" font-size="9.5" fill={k.muted}>{c.msg}</text>}
            {G.pills[c.id]!.map((name, j) => {
              const wv = pillW(name), top = p.y - R - 4 - (j + 1) * PILL_H - j * PILL_GAP
              const head = name.startsWith('HEAD')
              return (
                <g key={name}>
                  <rect x={p.x - wv / 2} y={top} width={wv} height={PILL_H} rx={PILL_H / 2}
                    fill={head ? k.ink : k.surface} stroke={head ? k.ink : k.line2} stroke-width={1} />
                  <text x={p.x} y={top + 11.5} text-anchor="middle" font-family="var(--mono)" font-size="10.5" font-weight={head ? 600 : 500} fill={head ? k.bg : k.ink2}>{name}</text>
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}

export function GitgraphView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const g = step.gitgraph!
  const opts = g.options
  const shown = !opts && S.solved && g.after ? g.after : g.before
  return (
    <>
      <Header step={step} tag="entdecken · git-graph" color={color} />
      <div class="gitbox" key={shown === g.before ? 'before' : 'after'}>
        <span class="mono muted" style={{ fontSize: '11.5px' }}>{shown === g.before ? 'vorher' : 'nachher'}</span>
        <div class="gitscroll"><GraphSvg g={shown} color={color} label={shown === g.before ? 'Graph vorher' : 'Graph nachher'} /></div>
      </div>
      <pre class="cmds mono" aria-label="Befehle">{g.commands.map((c) => `$ ${c}`).join('\n')}</pre>
      {opts && (
        <>
          <p class="mono muted" style={{ fontSize: '12px', margin: 0 }}>wie sieht der graph danach aus?</p>
          <div class="gcards" role="radiogroup" aria-label="Mögliche Ergebnisse">
            {S.gitOrder.map((id, i) => {
              const o = opts.find((x) => x.id === id)!
              const sel = S.gitPick === id, bad = S.gitWrong.includes(id), right = S.solved && id === g.answer
              return (
                <button key={id} type="button" role="radio" aria-checked={sel || right} class={`gcard ${sel && !right ? 'sel' : ''} ${bad ? 'wrong' : ''} ${right ? 'right' : ''}`}
                  disabled={S.solved || bad} aria-keyshortcuts={String(i + 1)} onClick={() => S.pickGraph(id)}>
                  <span class="row mono" style={{ fontSize: '12px', gap: '8px' }}>
                    <span class="key" aria-hidden="true">{i + 1}</span>
                    <span class="grow muted">ergebnis {String.fromCharCode(65 + i)}</span>
                    {bad && <span class="badc" style={{ fontWeight: 600 }}>✗ falsch</span>}
                    {right && <span class="okc" style={{ fontWeight: 600 }}>✓ richtig</span>}
                  </span>
                  <GraphSvg g={o.graph} color={color} fit label={`Ergebnis ${String.fromCharCode(65 + i)}`} />
                  {bad && o.why && <span class="ink2" style={{ fontSize: '13.5px' }}>{o.why}</span>}
                </button>
              )
            })}
          </div>
        </>
      )}
      {S.solved && <Solved explain={step.explain} note={step.note} revealed={S.revealed} label={opts ? undefined : '✓ ausgeführt'} />}
    </>
  )
}
