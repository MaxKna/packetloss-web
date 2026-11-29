// Linien-Illustrationen in der Pfadfarbe (Illo.swift), Viewbox 120×80
import type { CSSProperties, JSX } from 'preact'
import { useK } from './ctx'

export function Illo({ kind, color, class: cls, style }: { kind: string; color: string; class?: string; style?: CSSProperties }) {
  const k = useK()
  const st = { stroke: color, 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' } as const
  const els: JSX.Element[] = []
  const P = (d: string, o = 1) => els.push(<path d={d} {...st} stroke-opacity={o} />)
  const rect = (x: number, y: number, w: number, h: number, r: number, mode: 'fill' | 'bg' | 'none' = 'none') =>
    els.push(<rect x={x} y={y} width={w} height={h} rx={r} {...st} fill={mode === 'fill' ? color : mode === 'bg' ? k.surface : 'none'} />)
  const dot = (x: number, y: number, fill: boolean) => els.push(<circle cx={x} cy={y} r={7} {...st} fill={fill ? color : k.surface} />)
  const line = (pts: [number, number][], o = 1) => P('M' + pts.map((p) => p.join(' ')).join(' L'), o)
  const disc = (x: number, y: number, w: number) => els.push(<circle cx={x + w / 2} cy={y + w / 2} r={w / 2} fill={color} />)

  switch (kind) {
    case 'curve':
      line([[12, 70], [110, 70]], 0.45); line([[12, 70], [12, 8]], 0.45)
      P('M14 66 C50 64 80 46 106 10')
      P('M14 66 C50 63 80 60 106 54', 0.55)
      disc(101, 5, 10)
      break
    case 'row':
      for (let i = 0; i < 5; i++) rect(7 + i * 22, 24, 18, 30, 3, i === 2 ? 'fill' : 'none')
      break
    case 'buckets':
      for (let i = 0; i < 4; i++) rect(10 + i * 26, 46, 20, 24, 3)
      rect(62, 12, 20, 16, 3, 'fill'); line([[72, 28], [72, 40]])
      break
    case 'tree':
      line([[60, 14], [32, 40]], 0.6); line([[60, 14], [88, 40]], 0.6); line([[32, 40], [18, 66]], 0.6)
      line([[32, 40], [46, 66]], 0.6); line([[88, 40], [102, 66]], 0.6)
      ;([[60, 14], [32, 40], [88, 40], [18, 66], [46, 66], [102, 66]] as const).forEach((p, i) => dot(p[0], p[1], i === 0))
      break
    case 'bars':
      [14, 24, 34, 44, 54, 64].forEach((h, i) => rect(12 + i * 17, 72 - h, 11, h, 2, i === 5 ? 'fill' : 'none'))
      break
    case 'graph': {
      const N: [number, number][] = [[18, 20], [58, 12], [100, 24], [32, 62], [74, 50], [104, 68]]
      for (const [a, b] of [[0, 1], [1, 2], [0, 3], [1, 4], [3, 4], [4, 5], [2, 4]] as const) line([N[a]!, N[b]!], 0.6)
      N.forEach((p, i) => dot(p[0], p[1], i === 4))
      break
    }
    case 'grid':
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) rect(14 + c * 24, 10 + r * 22, 20, 16, 2, (r + c) % 3 === 0 ? 'fill' : 'none')
      break
    case 'arrows':
      rect(8, 16, 28, 48, 4); rect(84, 16, 28, 48, 4, 'fill')
      line([[44, 32], [74, 32]]); line([[66, 25], [74, 32], [66, 39]])
      line([[76, 50], [46, 50]], 0.6); line([[54, 43], [46, 50], [54, 57]], 0.6)
      break
    case 'braces':
      P('M44 10 C30 10 32 36 22 40 C32 44 30 70 44 70')
      P('M76 10 C90 10 88 36 98 40 C88 44 90 70 76 70')
      disc(55, 35, 10)
      break
    case 'lock':
      P('M46 34 L46 24 A14 14 0 0 1 74 24 L74 34')
      rect(34, 34, 52, 38, 6); disc(56, 48, 8)
      break
    case 'bolt':
      line([[68, 6], [36, 46], [58, 46], [52, 74], [84, 32], [62, 32], [68, 6]])
      break
    case 'stack':
      rect(24, 50, 72, 18, 4); rect(24, 30, 72, 18, 4, 'bg'); rect(24, 10, 72, 18, 4, 'fill')
      break
    case 'boxes':
      line([[38, 26], [82, 54]], 0.6); line([[38, 26], [38, 54]], 0.6)
      rect(18, 10, 40, 22, 4, 'fill'); rect(18, 50, 34, 20, 4, 'bg'); rect(66, 44, 40, 26, 4, 'bg')
      break
    case 'waves':
      [20, 40, 60].forEach((y, i) => {
        let d = `M8 ${y}`, x = 8
        for (let j = 0; j < 3; j++) { d += ` C${x + 12} ${y - 12} ${x + 24} ${y + 12} ${x + 36} ${y}`; x += 36 }
        P(d, i === 1 ? 1 : 0.5)
      })
      break
    case 'terminal':
      rect(10, 10, 100, 60, 6); line([[28, 30], [40, 40], [28, 50]]); line([[50, 52], [74, 52]])
      break
    case 'branch':
      line([[26, 72], [26, 8]])
      P('M26 52 C26 38 66 44 66 28 L66 16', 0.7)
      ;([[26, 64], [26, 40], [26, 14], [66, 16]] as const).forEach((p, i) => dot(p[0], p[1], i === 3))
      break
    default:
      break
  }
  return <svg viewBox="0 0 120 80" class={cls} style={style} aria-hidden="true" preserveAspectRatio="xMidYMid meet">{els}</svg>
}
