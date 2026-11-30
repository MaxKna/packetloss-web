// Geräte-Piktogramme für Netzwerk-Lektionen (Devices.swift): Frontansicht, Viewbox 120×80.
// Unbekannte Namen zeichnen ein Fragezeichen, damit neue Inhalte ältere Apps nicht brechen.
import type { JSX } from 'preact'
import { alpha, useK } from './ctx'

export const knownDevices = new Set([
  'internet', 'router', 'switch', 'patchpanel', 'ap', 'modem', 'firewall', 'pc', 'laptop', 'printer',
  'server', 'nas', 'phone', 'konnektor', 'terminal', 'rj45', 'fiber', 'usv', 'rack', 'cable',
  'ct', 'mrt', 'xray', 'card', 'workstation', 'node',
])

export function DeviceGlyph({ kind, color, accent, class: cls }: { kind: string; color?: string; accent?: string; class?: string }) {
  const k = useK()
  const ink = color ?? k.ink, acc = accent ?? k.accent
  const els: JSX.Element[] = []
  const base = { 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' } as const
  const strokeD = (d: string, c: string = ink) => els.push(<path d={d} {...base} stroke={c} />)
  const rr = (x: number, y: number, w: number, h: number, r = 4, c: string = ink, fill = 'none') =>
    els.push(<rect x={x} y={y} width={w} height={h} rx={r} {...base} stroke={c} fill={fill} />)
  const fillRR = (x: number, y: number, w: number, h: number, r: number, c: string) =>
    els.push(<rect x={x} y={y} width={w} height={h} rx={r} fill={c} />)
  const ellipse = (x: number, y: number, w: number, h: number, c: string = ink) =>
    els.push(<ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...base} stroke={c} />)
  const dot = (x: number, y: number, r: number, c: string) => els.push(<circle cx={x} cy={y} r={r} fill={c} />)
  const line = (pts: [number, number][], c: string = ink) => strokeD('M' + pts.map((p) => p.join(' ')).join(' L'), c)
  /** Ein RJ45-Port von vorn */
  const port = (x: number, y: number, w = 8, h = 7) => els.push(
    <path d={`M${x} ${y} L${x + w} ${y} L${x + w} ${y + h - 2} L${x + w * 0.7} ${y + h - 2} L${x + w * 0.7} ${y + h} L${x + w * 0.3} ${y + h} L${x + w * 0.3} ${y + h - 2} L${x} ${y + h - 2} Z`}
      fill="none" stroke={ink} stroke-width={1.6} stroke-linejoin="round" />,
  )
  const text = (t: string, x: number, y: number, size: number) => els.push(
    <text x={x} y={y} font-size={size} font-family="var(--mono), monospace" font-weight={500} fill={ink} text-anchor="middle" dominant-baseline="central">{t}</text>,
  )

  switch (kind) {
    case 'internet':
      strokeD('M30 60 C14 60 16 38 36 36 C38 20 58 14 66 22 C76 16 90 24 90 36 C106 38 108 60 92 60 Z')
      break
    case 'router':
      rr(14, 34, 92, 30)
      line([[30, 34], [24, 12]]); line([[90, 34], [96, 12]])
      for (let i = 0; i < 4; i++) port(22 + i * 12, 44)
      port(84, 44); dot(86, 58, 1.8, acc)
      for (let i = 0; i < 3; i++) dot(24 + i * 8, 58, 1.8, k.ok)
      break
    case 'switch':
      rr(6, 24, 108, 34, 3)
      for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) port(14 + i * 11.5, 32 + r * 12)
      for (let i = 0; i < 8; i++) dot(18 + i * 11.5, 28, 1.3, i % 3 === 0 ? k.warn : k.ok)
      break
    case 'patchpanel':
      rr(6, 24, 108, 34, 3)
      for (let i = 0; i < 8; i++) port(14 + i * 11.5, 38)
      for (let i = 0; i < 8; i++) text(String(i + 1), 18 + i * 11.5, 31, 6)
      line([[12, 52], [108, 52]], alpha(ink, 0.4))
      break
    case 'ap': {
      ellipse(22, 40, 76, 26)
      dot(60, 53, 2.2, k.ok)
      ;[14, 24].forEach((r, i) => {
        const dx = r * Math.SQRT1_2
        strokeD(`M${60 - dx} ${38 - dx} A${r} ${r} 0 0 1 ${60 + dx} ${38 - dx}`, alpha(acc, i === 0 ? 1 : 0.6))
      })
      break
    }
    case 'modem':
      rr(36, 14, 48, 56, 6)
      for (let i = 0; i < 4; i++) dot(48 + i * 8, 26, 1.8, i < 3 ? k.ok : k.faint)
      line([[46, 44], [74, 44]], alpha(ink, 0.5)); line([[46, 52], [74, 52]], alpha(ink, 0.5))
      line([[60, 70], [60, 78]])
      break
    case 'firewall':
      rr(14, 30, 92, 34, 3)
      for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
        const off = r % 2 === 0 ? 0 : 9
        rr(18 + i * 18 + off - (r % 2 === 0 ? 0 : 9), 33 + r * 10, 16, 8, 1, alpha(ink, 0.6))
      }
      dot(60, 20, 6, acc)
      break
    case 'pc':
      rr(18, 10, 84, 50, 4)
      line([[60, 60], [60, 70]]); line([[42, 72], [78, 72]])
      break
    case 'laptop':
      rr(26, 14, 68, 42, 3)
      line([[14, 64], [106, 64]]); line([[26, 56], [14, 64]]); line([[94, 56], [106, 64]])
      break
    case 'printer':
      rr(34, 8, 52, 18, 2); rr(16, 26, 88, 32, 4); rr(34, 48, 52, 24, 2)
      dot(92, 36, 2, k.ok)
      break
    case 'server':
      for (let r = 0; r < 3; r++) {
        const y = 12 + r * 20
        rr(20, y, 80, 16, 3); dot(30, y + 8, 2, k.ok); line([[62, y + 8], [92, y + 8]], alpha(ink, 0.5))
      }
      break
    case 'nas':
      rr(34, 8, 52, 64, 5)
      for (let r = 0; r < 4; r++) rr(40, 14 + r * 12, 40, 9, 2, alpha(ink, 0.7))
      dot(60, 66, 2, k.ok)
      break
    case 'phone':
      rr(22, 30, 76, 40, 6)
      strokeD('M28 30 L28 18 Q60 6 92 18 L92 30')
      for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) dot(48 + i * 12, 44 + r * 12, 2.4, ink)
      break
    case 'konnektor': {
      rr(16, 22, 88, 40, 5)
      const shield = 'M38 30 L50 26 L62 30 L62 40 Q62 50 50 54 Q38 50 38 40 Z'
      els.push(<path d={shield} fill={alpha(acc, 0.15)} />)
      strokeD(shield, acc)
      port(72, 32); port(86, 32)
      dot(76, 50, 1.8, k.ok); dot(84, 50, 1.8, k.ok)
      break
    }
    case 'terminal':
      rr(36, 10, 48, 62, 6); rr(42, 16, 36, 14, 2)
      for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) dot(50 + i * 10, 40 + r * 9, 2.2, ink)
      line([[46, 6], [74, 6]], acc)
      rr(50, 0, 20, 10, 1, acc)
      break
    case 'rj45':
      rr(30, 26, 44, 28, 3)
      line([[74, 30], [98, 30], [98, 50], [74, 50]])
      line([[30, 26], [20, 18], [14, 18]], acc)
      for (let i = 0; i < 8; i++) line([[36 + i * 4.6, 32], [36 + i * 4.6, 40]], acc)
      line([[98, 40], [116, 40]])
      break
    case 'fiber':
      [k.warn, acc].forEach((c, i) => {
        const y = 26 + i * 18
        rr(36, y, 34, 12, 2)
        line([[70, y + 6], [80, y + 6]])
        fillRR(26, y + 3, 10, 6, 1, c)
        line([[80, y + 6], [110, y + 6]], c)
      })
      break
    case 'usv':
      rr(36, 8, 48, 66, 5); rr(42, 14, 36, 14, 2)
      els.push(<path d="M64 36 L54 50 L62 50 L56 64 L68 48 L60 48 Z" fill={k.warn} />)
      break
    case 'rack':
      rr(30, 4, 60, 72, 3)
      for (let r = 0; r < 5; r++) {
        const y = 10 + r * 12
        rr(36, y, 48, 9, 1, alpha(ink, r === 4 ? 0.3 : 0.8))
        if (r < 4) dot(42, y + 4.5, 1.4, k.ok)
      }
      break
    case 'ct':
    case 'mrt':
      if (kind === 'mrt') { rr(30, 6, 60, 54, 10); ellipse(45, 18, 30, 30) }
      else { ellipse(32, 6, 56, 56); ellipse(46, 20, 28, 28) }
      fillRR(10, 32, 70, 7, 2, alpha(acc, 0.25)); rr(10, 32, 70, 7, 2, acc)
      line([[24, 39], [24, 70]]); line([[14, 70], [34, 70]])
      line([[60, 62], [60, 74]]); line([[44, 74], [76, 74]])
      break
    case 'xray':
      line([[20, 74], [20, 8]]); line([[20, 8], [62, 8]])
      rr(54, 8, 18, 14, 3)
      els.push(<path d="M58 22 L46 48 M68 22 L80 48" fill="none" stroke={alpha(acc, 0.7)} stroke-width={1.6} stroke-linecap="round" stroke-dasharray="3 3" />)
      fillRR(34, 48, 58, 8, 2, alpha(acc, 0.25)); rr(34, 48, 58, 8, 2, acc)
      line([[44, 56], [44, 74]]); line([[82, 56], [82, 74]])
      break
    case 'card':
      rr(18, 16, 84, 50, 6)
      fillRR(28, 30, 18, 14, 2, alpha(k.warn, 0.8))
      line([[28, 37], [46, 37]], alpha(ink, 0.5)); line([[37, 30], [37, 44]], alpha(ink, 0.5))
      line([[56, 30], [92, 30]], alpha(ink, 0.6)); line([[56, 40], [84, 40]], alpha(ink, 0.6))
      line([[28, 56], [70, 56]], alpha(ink, 0.4))
      break
    case 'workstation':
      rr(8, 12, 50, 36, 3); rr(62, 12, 50, 36, 3)
      line([[33, 48], [33, 58]]); line([[87, 48], [87, 58]]); line([[20, 60], [100, 60]])
      rr(16, 18, 38, 24, 1, alpha(acc, 0.5)); rr(66, 18, 38, 24, 1, alpha(acc, 0.5))
      break
    case 'cable':
      strokeD('M10 56 C50 70 70 10 110 24', acc)
      break
    case 'node':
      // Neutraler Knoten für Graphen und Aufrufbäume
      els.push(<circle cx={60} cy={40} r={24} fill={alpha(acc, 0.12)} stroke={acc} stroke-width={3} />)
      dot(60, 40, 5, ink)
      break
    default:
      text('?', 60, 40, 34)
  }
  return <svg viewBox="0 0 120 80" class={cls} aria-hidden="true" preserveAspectRatio="xMidYMid meet">{els}</svg>
}
