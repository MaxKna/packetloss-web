// Erkunden-Schritte ab App 0.5.0: sort, match, subnet, trace. Nicht bewertet; Weiter erst, wenn gelöst.
import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import type { LessonStep, TopoNode } from '../kernel/content'
import type { SessionModel } from '../kernel/session'
import { estToPos, subnetRange } from '../kernel/steps'
import { useK } from './ctx'
import { useDrag } from './drag'
import { Callout, H2, Inline, Tag2 } from './bits'
import { DeviceGlyph } from './Devices'
import { NetPlan, type NodeLook } from './Topology'

export function Header({ step, tag, color }: { step: LessonStep; tag: string; color: string }) {
  return (
    <>
      <Tag2 text={tag} color={color} />
      {step.title && <H2 t={step.title} />}
      {step.lead && <p class="lead">{step.lead}</p>}
    </>
  )
}

/** Erklärung nach dem Lösen, darunter die optionale Notiz. `revealed`: Lösung wurde gezeigt statt gefunden. */
export function Solved({ explain, note, revealed, label, children }: {
  explain?: string; note?: string; revealed?: boolean; label?: string; children?: ComponentChildren
}) {
  return (
    <>
      <div class="solved" role="status">
        <span class={`${revealed ? 'ink2' : 'okc'} mono`} style={{ fontWeight: 600 }}>{revealed ? 'lösung' : (label ?? '✓ richtig')}</span>
        {children}
        {explain && <span>{explain}</span>}
      </div>
      {note && <Callout>{note}</Callout>}
    </>
  )
}

// MARK: sort

export function SortView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const text = (id: string) => step.sortItems?.find((x) => x.id === id)?.text ?? id
  const list = useRef<HTMLOListElement>(null)
  const d = useDrag((id, target) => S.dragSort(id, target), (id, target) => id !== target)
  // Nach dem Verschieben bleibt der Fokus auf dem bewegten Eintrag
  useEffect(() => {
    if (!S.sortSel) return
    const el = list.current?.querySelector<HTMLButtonElement>(`[data-id="${S.sortSel}"]`)
    if (el && list.current?.contains(document.activeElement) && document.activeElement !== el) el.focus()
  }, [S.sortOrder])
  const res = S.sortResult
  const okN = res ? res.filter(Boolean).length : 0
  const n = S.sortOrder.length
  return (
    <>
      <Header step={step} tag="entdecken · reihenfolge" color={color} />
      <p class="mono muted desk" style={{ fontSize: '13px', margin: 0 }}>anklicken und mit ↑ ↓ verschieben, oder ziehen</p>
      <p class="mono muted mob" style={{ fontSize: '13px', margin: 0 }}>antippen und mit den pfeilen verschieben, oder ziehen</p>
      <ol class="sortlist" ref={list}>
        {S.sortOrder.map((id, i) => {
          const sel = S.sortSel === id
          const mark = res ? (res[i] ? 'right' : 'wrong') : ''
          return (
            <li key={id} class={`sortitem ${sel ? 'sel' : ''} ${mark} ${d.srcClass(id, !S.sortSolved)} ${d.tgtClass(id)}`}
              {...d.src(id, !S.sortSolved)} {...d.tgt(id)}>
              <button type="button" class="sortmain" data-id={id} disabled={S.sortSolved} aria-pressed={sel}
                aria-description={res ? (res[i] ? 'richtige Stelle' : 'falsche Stelle') : undefined}
                aria-keyshortcuts="ArrowUp ArrowDown"
                onClick={() => S.selectSort(id)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                  e.preventDefault(); e.stopPropagation()
                  S.moveSort(id, e.key === 'ArrowUp' ? -1 : 1)
                }}>
                <span class="mono num tnum">{i + 1}</span>
                <span class="grow">{text(id)}</span>
                {res && <span class={`mono ${res[i] ? 'okc' : 'badc'}`} aria-hidden="true">{res[i] ? '✓' : '✗'}</span>}
              </button>
              {sel && !S.sortSolved && (
                <span class="arrows">
                  <button type="button" class="iconbtn" aria-label="nach oben" disabled={i === 0} onClick={() => S.moveSort(id, -1)}>↑</button>
                  <button type="button" class="iconbtn" aria-label="nach unten" disabled={i === n - 1} onClick={() => S.moveSort(id, 1)}>↓</button>
                </span>
              )}
            </li>
          )
        })}
      </ol>
      {res && !S.sortSolved && <div class="hint" role="status">Noch nicht: {okN} von {n} an der richtigen Stelle. Verschieb die rot markierten.</div>}
      {S.sortSolved && <Solved explain={step.explain} note={step.note} />}
    </>
  )
}

// MARK: match

/** Farbe eines Paars nach seiner Nummer */
const PAIR_HUES = ['var(--accent)', 'var(--warn)', 'var(--pair4)', 'var(--pair5)', 'var(--pair6)', 'var(--ink2)']
const pairColor = (n: number) => PAIR_HUES[(n - 1) % PAIR_HUES.length]!

export function MatchView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const pairs = step.pairs ?? []
  const right = (rid: string) => pairs.find((p) => p.id === rid)?.right ?? rid
  const ownerOf = (rid: string) => Object.keys(S.matchPairs).find((l) => S.matchPairs[l] === rid)
  const paired = Object.keys(S.matchPairs).length
  // Ziehen: rechtes Element auf ein linkes
  const d = useDrag((rid, left) => S.dragPair(left, rid), (rid, left) => S.matchPairs[left] !== rid)
  return (
    <>
      <Header step={step} tag="entdecken · zuordnen" color={color} />
      <p class="mono muted" style={{ fontSize: '13px', margin: 0 }}>erst links wählen, dann rechts · oder rechts nach links ziehen · nochmal antippen löst</p>
      <div class="match">
        <div class="col matchcol" role="group" aria-label="Links">
          {pairs.map((p) => {
            const num = S.pairNumber(step, p.id), sel = S.matchSel === p.id, wrong = S.matchWrong.includes(p.id)
            const c = num ? pairColor(num) : undefined
            return (
              <button key={p.id} type="button" class={`mitem ${sel ? 'sel' : ''} ${wrong ? 'wrong' : ''} ${S.matchSolved ? 'right' : ''} ${d.tgtClass(p.id)}`}
                disabled={S.matchSolved} aria-pressed={sel} {...d.tgt(p.id)}
                aria-description={num ? `Paar ${num} mit ${right(S.matchPairs[p.id]!)}` : wrong ? 'falsch gepaart' : undefined}
                style={c && !S.matchSolved ? { borderColor: c } : undefined}
                onClick={() => S.tapLeft(p.id)}>
                <span class="grow">{p.left}</span>
                {num !== undefined && <span class="badge mono" style={{ background: S.matchSolved ? 'var(--ok)' : c }}>{num}</span>}
              </button>
            )
          })}
        </div>
        <div class="col matchcol" role="group" aria-label="Rechts">
          {S.matchRight.map((rid) => {
            const owner = ownerOf(rid), num = owner ? S.pairNumber(step, owner) : undefined
            const c = num ? pairColor(num) : undefined
            return (
              <button key={rid} type="button" class={`mitem ${S.matchSolved ? 'right' : ''} ${S.matchSel !== null && !owner ? 'target' : ''} ${d.srcClass(rid, !S.matchSolved)}`}
                disabled={S.matchSolved} aria-description={num ? `Paar ${num}` : undefined} {...d.src(rid, !S.matchSolved)}
                style={c && !S.matchSolved ? { borderColor: c } : undefined}
                onClick={() => S.tapRight(rid)}>
                {num !== undefined && <span class="badge mono" style={{ background: S.matchSolved ? 'var(--ok)' : c }}>{num}</span>}
                <span class="grow">{right(rid)}</span>
              </button>
            )
          })}
        </div>
      </div>
      {!S.matchSolved && S.matchWrong.length > 0 && (
        <div class="hint" role="status">{S.matchWrong.length === 1 ? '1 Paar stimmt nicht' : `${S.matchWrong.length} Paare stimmen nicht`} und wurde{S.matchWrong.length === 1 ? '' : 'n'} gelöst. Probier es nochmal.</div>
      )}
      {!S.matchSolved && S.matchWrong.length === 0 && <div class="mono muted tnum" style={{ fontSize: '12px' }}>{paired}/{pairs.length} gepaart</div>}
      {S.matchSolved && <Solved explain={step.explain} note={step.note} />}
    </>
  )
}

// MARK: subnet

export function SubnetView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const { min, max } = subnetRange(step)
  const info = S.subnetInfo(step)
  const p = S.prefix
  const ask = step.subnetAsk
  const row = (l: string, v: string) => <div class="kv"><span class="muted">{l}</span><span class="mono tnum">{v}</span></div>
  return (
    <>
      <Header step={step} tag="entdecken · subnetz" color={color} />
      <div class="subnet">
        <div class="mono cidr tnum" aria-live="polite">{info.cidr}</div>
        <div class="bits" role="img" aria-label={`${p} Bits Netzteil, ${32 - p} Bits Geräteteil`}>
          {[0, 1, 2, 3].map((o) => (
            <span key={o} class="octet">
              {info.bits.slice(o * 8, o * 8 + 8).split('').map((b, j) => {
                const net = o * 8 + j < p
                return <span key={j} class={`bit ${net ? 'net' : 'host'}`} style={net ? { background: color } : undefined}>{b}</span>
              })}
            </span>
          ))}
        </div>
        <div class="row mono" style={{ fontSize: '11.5px', gap: '12px' }}>
          <span class="row" style={{ gap: '6px' }}><i class="sw" style={{ background: color }} />netzteil · {p} bit</span>
          <span class="row" style={{ gap: '6px' }}><i class="sw host" />geräteteil · {32 - p} bit</span>
        </div>
        <div class="slider row" style={{ gap: '10px' }}>
          <button type="button" class="iconbtn step" aria-label="Präfix kleiner" disabled={p <= min || S.subnetSolved} onClick={() => S.setPrefix(step, p - 1)}>−</button>
          <input type="range" class="grow" min={min} max={max} step={1} value={p} disabled={S.subnetSolved}
            aria-label="Präfixlänge" aria-valuetext={`/${p}`} aria-keyshortcuts="ArrowLeft ArrowRight"
            style={{ accentColor: color }}
            onInput={(e) => S.setPrefix(step, Number((e.target as HTMLInputElement).value))} />
          <button type="button" class="iconbtn step" aria-label="Präfix größer" disabled={p >= max || S.subnetSolved} onClick={() => S.setPrefix(step, p + 1)}>+</button>
          <span class="mono tnum" style={{ fontSize: '17px', fontWeight: 600, minWidth: '36px' }}>/{p}</span>
        </div>
        <div class="kvs">
          {row('Subnetzmaske', info.mask)}
          {row('Netzadresse', info.network)}
          {row('Broadcast', info.broadcast)}
          {row('Erste Geräteadresse', info.first)}
          {row('Letzte Geräteadresse', info.last)}
          {row('Nutzbare Adressen', info.usable.toLocaleString('de-DE'))}
        </div>
      </div>
      {ask && (
        <div class="infopanel col" style={{ gap: '6px' }}>
          <span class="mono" style={{ fontSize: '12px', color }}>frage</span>
          <span style={{ fontSize: '16px', fontWeight: 600 }}>{ask.prompt}</span>
        </div>
      )}
      {ask && S.subnetOk === false && <div class="hint" role="status">Noch nicht: {info.usable.toLocaleString('de-DE')} nutzbare Adressen</div>}
      {ask && S.subnetSolved && <Solved explain={ask.explain} note={step.note} />}
      {!ask && step.note && S.subnetMoved && <Callout>{step.note}</Callout>}
    </>
  )
}

// MARK: trace

export function TraceView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const k = useK()
  const hops = step.hops ?? []
  const h = hops[S.hop]
  const prev = S.hop > 0 ? hops[S.hop - 1] : undefined
  const node = (id: string | undefined) => (step.nodes ?? []).find((n) => n.id === id)
  const cur = node(h?.at)
  const visited = new Set(hops.slice(0, S.hop).map((x) => x.at))
  const asking = h?.ask !== undefined && !S.hopAnswered
  const look = (n: TopoNode): NodeLook => {
    const isCur = n.id === h?.at
    const wrong = S.hopWrong === n.id
    const answer = h?.ask && S.hopAnswered && h.ask.answer === n.id
    return {
      ring: answer ? k.ok : wrong ? k.bad : isCur ? color : visited.has(n.id) ? `color-mix(in srgb, ${color} 50%, transparent)` : k.line,
      bg: answer ? k.okSoft : wrong ? k.badSoft : isCur ? `color-mix(in srgb, ${color} 12%, ${k.bg})` : k.bg,
      thick: isCur || !!answer || wrong,
      pressed: isCur,
      desc: isCur ? 'Paket ist hier' : answer ? 'richtige Antwort' : wrong ? 'falsch' : visited.has(n.id) ? 'schon passiert' : undefined,
    }
  }
  const done = S.traceDone(step)
  return (
    <>
      <Header step={step} tag="entdecken · paketweg" color={color} />
      <div class="row mono muted" style={{ fontSize: '12px' }}>
        <span class="grow">{asking ? 'frage' : 'folge dem paket'}</span>
        <span class="tnum">schritt {S.hop + 1}/{hops.length}</span>
      </div>
      <div class="topo-layout">
        <NetPlan step={step} color={color} look={look} packet={h?.at} disabled={!asking}
          hiLink={(l) => !!prev && !!h && ((l.a === prev.at && l.b === h.at) || (l.b === prev.at && l.a === h.at))}
          onTap={(id) => S.tapTrace(id, step)} />
        <div class="col" style={{ gap: '12px' }}>
          {cur && h && (
            <div class="infopanel" aria-live="polite">
              <DeviceGlyph kind={cur.kind} accent={color} />
              <div class="col" style={{ gap: '4px' }}>
                <span style={{ fontSize: '15px', fontWeight: 600 }}>{cur.label}</span>
                <span class="ink2" style={{ fontSize: '14px' }}><Inline text={h.text} /></span>
              </div>
            </div>
          )}
          {h?.ask && (
            <div class="infopanel col" style={{ gap: '6px', background: S.hopAnswered ? 'var(--okSoft)' : undefined }}>
              <span class="mono" style={{ fontSize: '12px', color: S.hopAnswered ? 'var(--ok)' : color }}>{S.hopAnswered ? '✓ richtig' : 'frage'}</span>
              <span style={{ fontSize: '16px', fontWeight: 600 }}>{h.ask.prompt}</span>
              {!S.hopAnswered && <span class="muted" style={{ fontSize: '13px' }}>Tippe das Gerät im Plan an.</span>}
              {S.hopAnswered && h.ask.explain && <span class="ink2" style={{ fontSize: '14px' }}><Inline text={h.ask.explain} /></span>}
            </div>
          )}
          {S.hopWrong !== null && !S.hopAnswered && <div class="hint" role="status">Noch nicht: {node(S.hopWrong)?.label ?? S.hopWrong} ist es nicht. Schau, wohin die Verbindungen führen.</div>}
          {done && (step.explain || step.note) && (
            <>
              {step.explain && <div class="solved" role="status"><span class="okc mono" style={{ fontWeight: 600 }}>✓ angekommen</span><span>{step.explain}</span></div>}
              {step.note && <Callout>{step.note}</Callout>}
            </>
          )}
        </div>
      </div>
    </>
  )
}

// MARK: sequence (ab 0.7.0)

export function SequenceView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const q = step.sequence!
  const n = q.actors.length
  const col = (id: string) => q.actors.findIndex((a) => a.id === id)
  const label = (id: string) => q.actors.find((a) => a.id === id)?.label ?? id
  const msg = (id: string) => q.messages.find((m) => m.id === id)!
  const at = (i: number) => `${((i + 0.5) / n) * 100}%`
  const slots = S.seqSlots(step)
  const firstFree = slots.indexOf(null)
  // Ziehen: Ziele sind die nicht fixen Plätze (`s<i>`) und der Vorrat (`pool`)
  const slotOf = (t: string) => (t === 'pool' ? null : Number(t.slice(1)))
  const d = useDrag((id, t) => S.dropMessage(step, id, slotOf(t)),
    (id, t) => (t === 'pool' ? S.seqPlaced.includes(id) : slots[slotOf(t)!] !== id))
  const arrow = (id: string) => {
    const m = msg(id), a = col(m.from), b = col(m.to)
    const lo = Math.min(a, b), hi = Math.max(a, b)
    const left = ((lo + 0.5) / n) * 100, right = 100 - ((hi + 0.5) / n) * 100
    const leftHalf = (lo + hi + 1) / 2 / n <= 0.5
    return (
      <>
        <span class="seqtext" style={leftHalf ? { left: `${left}%`, right: 0, textAlign: 'left' } : { left: 0, right: `${right}%`, textAlign: 'right' }}>{m.text}</span>
        <span class={`seqarrow ${b < a ? 'rtl' : ''}`} style={{ left: `${left}%`, right: `${right}%` }} />
      </>
    )
  }
  return (
    <>
      <Header step={step} tag="entdecken · ablaufdiagramm" color={color} />
      <p class="mono muted" style={{ fontSize: '13px', margin: 0 }}>nachricht antippen legt sie auf den nächsten platz, oder auf einen platz ziehen · gelegte antippen nimmt sie zurück</p>
      <div class="seq" role="group" aria-label="Ablaufdiagramm">
        <div class="seqhead">
          {q.actors.map((a, i) => <span key={a.id} class="seqactor" style={{ left: at(i) }}>{a.label}</span>)}
        </div>
        <div class="seqbody">
          {q.actors.map((a, i) => <span key={a.id} class="lifeline" style={{ left: `calc(var(--gut) + (100% - var(--gut)) * ${(i + 0.5) / n})` }} aria-hidden="true" />)}
          {slots.map((id, i) => {
            const fixed = id !== null && q.fixed.includes(id)
            const right = S.solved
            const num = <span class="seqnum mono tnum" aria-hidden="true">{i + 1}</span>
            if (id === null) {
              return (
                <div key={`e${i}`} class={`seqrow empty ${i === firstFree ? 'next' : ''} ${d.tgtClass(`s${i}`)}`} style={i === firstFree ? { borderColor: color } : undefined}
                  {...(S.solved ? {} : d.tgt(`s${i}`))}>
                  {num}<span class="seqlane"><span class="mono faint" style={{ fontSize: '12px' }}>{i === firstFree ? 'nächster platz' : 'frei'}</span></span>
                </div>
              )
            }
            const m = msg(id)
            const desc = `${i + 1}: ${m.text}, ${label(m.from)} an ${label(m.to)}${fixed ? ', fest' : ''}`
            const inner = <>{num}<span class="seqlane">{arrow(id)}</span>{fixed && <span class="seqfix mono" aria-hidden="true">fest</span>}{right && <span class="seqfix mono okc" aria-hidden="true">✓</span>}</>
            return fixed || S.solved
              ? <div key={id} class={`seqrow ${fixed ? 'fixed' : ''} ${right ? 'right' : ''}`} aria-label={desc}>{inner}</div>
              : <button key={id} type="button" class={`seqrow placed ${d.srcClass(id, true)} ${d.tgtClass(`s${i}`)}`} aria-label={`${desc}. Zurücknehmen`}
                {...d.src(id, true)} {...d.tgt(`s${i}`)} onClick={() => S.unplaceMessage(id)}>{inner}</button>
          })}
        </div>
      </div>
      {!S.solved && S.seqGood !== null && (
        <div class="hint" role="status">{S.seqGood === 0 ? 'Schon die erste stimmt nicht.' : `Bis Nachricht ${S.seqGood} stimmt es.`}</div>
      )}
      {!S.solved && (S.seqAvailable.length > 0 || d.drag !== null) && (
        <div class={`seqpool ${d.tgtClass('pool')}`} role="group" aria-label="Nachrichten" {...d.tgt('pool')}>
          {S.seqAvailable.length === 0 && <span class="droppool mono muted">zurück in den vorrat</span>}
          {S.seqAvailable.map((id, i) => {
            const m = msg(id)
            return (
              <button key={id} type="button" class={`seqtile ${d.srcClass(id, true)}`} aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
                {...d.src(id, true)} onClick={() => S.placeMessage(id)}>
                {i < 9 && <span class="key desk" aria-hidden="true">{i + 1}</span>}
                <span class="col grow" style={{ gap: '2px' }}>
                  <span>{m.text}</span>
                  <span class="mono muted" style={{ fontSize: '11.5px' }}>{label(m.from)} → {label(m.to)}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
      {S.solved && <Solved explain={step.explain} note={step.note} revealed={S.revealed} />}
    </>
  )
}

// MARK: estimate (ab 0.7.0)

/** Zahl wie sonst in der App (de-DE, Punkt als Tausendertrenner) mit fester Zahl an Nachkommastellen */
export const fmtEst = (v: number, decimals = 0) =>
  new Intl.NumberFormat('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v)

const POS_STEPS = 1000

export function EstimateView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const e = step.estimate!
  const d = e.decimals ?? 0
  const v = S.estValue
  const unit = e.unit ? ` ${e.unit}` : ''
  const atMin = v <= e.min, atMax = v >= e.max
  return (
    <>
      <Header step={step} tag="entdecken · schätzen" color={color} />
      <div class="subnet estimate">
        <span style={{ fontSize: '16px', fontWeight: 600 }}>{e.prompt}</span>
        <div class="row base" style={{ gap: '8px', flexWrap: 'wrap' }} aria-live="polite">
          <span class="mono tnum estval" style={{ color: S.solved ? 'var(--ok)' : undefined }}>{fmtEst(v, d)}</span>
          {e.unit && <span class="muted" style={{ fontSize: '15px' }}>{e.unit}</span>}
        </div>
        <div class="col" style={{ gap: '4px' }}>
          <div class="slider row" style={{ gap: '10px' }}>
            <button type="button" class="iconbtn step" aria-label="weniger" disabled={atMin || S.solved} onClick={() => S.nudgeEstimate(step, -1)}>−</button>
            <input type="range" class="grow" min={0} max={POS_STEPS} step={1} value={Math.round(estToPos(e, v) * POS_STEPS)} disabled={S.solved}
              aria-label={e.prompt} aria-valuetext={`${fmtEst(v, d)}${unit}`} aria-keyshortcuts="ArrowLeft ArrowRight"
              style={{ accentColor: color }}
              onInput={(ev) => S.setEstimatePos(step, Number((ev.target as HTMLInputElement).value) / POS_STEPS)} />
            <button type="button" class="iconbtn step" aria-label="mehr" disabled={atMax || S.solved} onClick={() => S.nudgeEstimate(step, 1)}>+</button>
          </div>
          <div class="row mono faint tnum" style={{ fontSize: '11.5px', padding: '0 46px', justifyContent: 'space-between' }}>
            <span>{fmtEst(e.min, d)}</span>
            {e.scale === 'log' && <span>log. skala</span>}
            <span>{fmtEst(e.max, d)}</span>
          </div>
        </div>
      </div>
      {!S.solved && S.estResult && <div class="hint" role="status">{S.estResult === 'high' ? 'Zu hoch.' : 'Zu niedrig.'}</div>}
      {S.solved && (
        <Solved explain={step.explain} note={step.note} revealed={S.revealed}>
          <span class="mono">Genau: {fmtEst(e.answer, Math.max(d, decimalsOf(e.answer)))}{unit}</span>
        </Solved>
      )}
    </>
  )
}
const decimalsOf = (x: number) => Math.min(2, (String(x).split('.')[1] ?? '').length)
