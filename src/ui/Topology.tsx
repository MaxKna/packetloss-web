// Schritt „topology“: Netzplan zum Antippen (TopologyView.swift). Erst erkunden, dann optional eine Frage.
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { LessonStep, TopoAsk, TopoLink, TopoNode } from '../kernel/content'
import type { SessionModel } from '../kernel/session'
import { useK } from './ctx'
import { H2, Inline, Tag2 } from './bits'
import { DeviceGlyph } from './Devices'

// Höhe kommt aus dem CSS (Handy 340 px, Desktop größer); 340 gilt, solange nichts gemessen ist.
const HEIGHT = 340, PADX = 36, PADY = 30

/** Darstellung eines Geräts im Plan */
export interface NodeLook { ring: string; bg: string; thick: boolean; desc?: string; pressed?: boolean }

/**
 * Netzplan (Geräte und Verbindungen) für topology und trace. `look` bestimmt Ring und Hintergrund je Gerät,
 * `hiLink` hebt Verbindungen hervor, `packet` zeichnet den Paket-Punkt an einem Gerät.
 */
export function NetPlan({ step, color, look, onTap, disabled, hiLink, packet }: {
  step: LessonStep; color: string
  look: (n: TopoNode) => NodeLook
  onTap: (id: string) => void
  disabled?: boolean
  hiLink?: (l: TopoLink) => boolean
  packet?: string
}) {
  const k = useK()
  const nodes = step.nodes ?? []
  const node = (id: string | null | undefined) => nodes.find((n) => n.id === id)
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(320)
  const [h, setH] = useState(HEIGHT)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const upd = () => { setW(el.clientWidth || 320); setH(el.clientHeight || HEIGHT) }
    upd()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(upd)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const pt = (n: TopoNode) => ({ x: PADX + n.x * (w - 2 * PADX), y: PADY + n.y * (h - 2 * PADY) })
  const pk = node(packet)
  return (
    <div class="topo" ref={box}>
      <svg class="links" aria-hidden="true">
        {(step.links ?? []).map((l, i) => {
          const a = node(l.a), b = node(l.b)
          if (!a || !b) return null
          const pa = pt(a), pb = pt(b), vpn = l.style === 'vpn', hi = hiLink?.(l) ?? false
          const mid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 }
          const tw = (l.label?.length ?? 0) * 5.7 + 6
          return (
            <g key={i} class={hi ? 'hi' : undefined}>
              <line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke={hi || vpn ? color : k.line2} stroke-width={hi ? 3.5 : vpn ? 2.5 : 1.6}
                stroke-linecap="round" stroke-dasharray={l.style === 'wifi' ? '4 4' : undefined} />
              {l.label && (
                <>
                  <rect x={mid.x - tw / 2} y={mid.y - 7.5} width={tw} height={15} rx={3} fill={k.surface} />
                  <text x={mid.x} y={mid.y} text-anchor="middle" dominant-baseline="central" font-family="var(--mono), monospace" font-size={9.5} fill={k.muted}>{l.label}</text>
                </>
              )}
            </g>
          )
        })}
      </svg>
      {nodes.map((n) => {
        const p = pt(n), L = look(n)
        return (
          <button key={n.id} type="button" class="node" style={{ left: `${p.x}px`, top: `${p.y}px` }} disabled={disabled}
            aria-label={n.label} aria-pressed={L.pressed} aria-description={L.desc}
            onClick={() => onTap(n.id)}>
            <span class="g" style={{ background: L.bg, boxShadow: `inset 0 0 0 ${L.thick ? 2 : 1}px ${L.ring}` }}>
              <DeviceGlyph kind={n.kind} accent={color} />
            </span>
            <span class="lbl">{n.label}</span>
          </button>
        )
      })}
      {pk && (() => { const p = pt(pk); return <span class="packet" aria-hidden="true" style={{ left: `${p.x + 20}px`, top: `${p.y - 20}px`, background: color }} /> })()}
    </div>
  )
}

export function TopologyView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const k = useK()
  const nodes = step.nodes ?? []
  const node = (id: string | null | undefined) => nodes.find((n) => n.id === id)
  const asking = step.ask !== undefined && S.askStarted
  const withInfo = nodes.filter((n) => n.info !== undefined)
  const need = Math.min(step.minTaps ?? withInfo.length, withInfo.length)
  const seenN = withInfo.filter((n) => S.tapped.has(n.id)).length

  const answered = S.askPick !== null
  const focus = node(S.focusNode)
  const look = (n: TopoNode): NodeLook => {
    const isFocus = S.focusNode === n.id, seen = S.tapped.has(n.id)
    const isAnswer = answered && step.ask?.answer === n.id
    const wrongPick = answered && S.askPick === n.id && !isAnswer
    return {
      ring: isAnswer ? k.ok : wrongPick ? k.bad : isFocus ? color : seen ? k.line2 : n.info !== undefined ? `color-mix(in srgb, ${color} 50%, transparent)` : k.line,
      bg: isAnswer ? k.okSoft : wrongPick ? k.badSoft : k.bg,
      thick: isFocus || isAnswer || wrongPick,
      pressed: isFocus,
      desc: isAnswer ? 'richtige Antwort' : wrongPick ? 'deine Antwort, falsch' : seen ? 'erkundet' : undefined,
    }
  }
  return (
    <>
      <Tag2 text="entdecken · netzplan" color={color} />
      {step.title && <H2 t={step.title} />}
      {step.lead && <p class="lead">{step.lead}</p>}
      <div class="row mono muted" style={{ fontSize: '12px' }}>
        <span class="grow">{asking ? 'frage' : 'tippe die geräte an'}</span>
        <span class="tnum">{seenN}/{need} erkundet</span>
      </div>
      <div class="topo-layout">
        <NetPlan step={step} color={color} look={look} disabled={answered} onTap={(id) => S.tapNode(id, step)} />
        {step.ask && asking ? <AskPanel S={S} ask={step.ask} label={(id) => node(id)?.label ?? id} color={color} />
          : focus && focus.info !== undefined ? (
            <div class="infopanel">
              <DeviceGlyph kind={focus.kind} accent={color} />
              <div class="col" style={{ gap: '4px' }}>
                <span style={{ fontSize: '15px', fontWeight: 600 }}>{focus.label}</span>
                <span class="ink2" style={{ fontSize: '14px' }}><Inline text={focus.info} /></span>
              </div>
            </div>
          ) : (
            <div class="infopanel desk" aria-hidden="true">
              <span class="muted" style={{ fontSize: '14px' }}>Klicke ein Gerät im Plan an. Hier erscheint dann, was es tut.</span>
            </div>
          )}
      </div>
    </>
  )
}

function AskPanel({ S, ask, label, color }: { S: SessionModel; ask: TopoAsk; label: (id: string) => string; color: string }) {
  if (S.askPick !== null) {
    const ok = S.askPick === ask.answer
    return (
      <div class="infopanel col" style={{ gap: '6px', background: ok ? 'var(--okSoft)' : 'var(--badSoft)' }}>
        <span class={`mono ${ok ? 'okc' : 'badc'}`} style={{ fontSize: '13px', fontWeight: 600 }}>
          {ok ? '✓ richtig' : `✗ nicht ganz · gemeint ist ${label(ask.answer)}`}
        </span>
        {ask.explain && <span class="ink2" style={{ fontSize: '14px' }}><Inline text={ask.explain} /></span>}
      </div>
    )
  }
  return (
    <div class="infopanel col" style={{ gap: '6px' }}>
      <span class="mono" style={{ fontSize: '12px', color }}>frage</span>
      <span style={{ fontSize: '16px', fontWeight: 600 }}>{ask.prompt}</span>
      <span class="muted" style={{ fontSize: '13px' }}>Tippe das Gerät im Plan an.</span>
    </div>
  )
}
