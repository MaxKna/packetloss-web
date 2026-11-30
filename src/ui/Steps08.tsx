// Erkunden-Schritte ab App 0.8.0: buckets (Kategorien), terminal (Mini-Terminal), packet (Paket zerlegen), sim (Simulation).
// Nicht bewertet; Weiter erst, wenn gelöst. Zustände nie nur über Farbe: ✓/✗ oder Text.
import type { LessonStep } from '../kernel/content'
import type { SessionModel } from '../kernel/session'
import { fmtSim, packetLayout, packetRuler, shortLabel, simBar, termPrompt } from '../kernel/steps08'
import { Header, Solved } from './Steps'
import { useDrag } from './drag'

// MARK: buckets

export function BucketsView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const b = step.buckets!
  const item = (id: string) => b.items.find((x) => x.id === id)!
  const label = (id: string) => b.buckets.find((x) => x.id === id)?.label ?? id
  const sel = S.bkSel
  const wrong = S.bkWrong.map(item)
  // Ziehen: Kachel (Vorrat oder Eimer) auf einen Eimer oder zurück in den Vorrat (`pool`)
  const d = useDrag((id, t) => S.dragBucketItem(step, id, t === 'pool' ? null : t),
    (id, t) => (t === 'pool' ? S.bkPlace[id] !== undefined : S.bkPlace[id] !== t))
  return (
    <>
      <Header step={step} tag="entdecken · kategorien" color={color} />
      <p class="mono muted" style={{ fontSize: '13px', margin: 0 }}>kachel antippen, dann die kategorie, oder hineinziehen · einsortierte antippen nimmt sie zurück</p>
      <div class={`bkgrid n${b.buckets.length}`}>
        {b.buckets.map((bk, i) => {
          const inside = S.bkPool.filter((id) => S.bkPlace[id] === bk.id)
          const target = sel !== null && !S.solved
          return (
            <div key={bk.id} class={`bucket ${target ? 'target' : ''} ${d.tgtClass(bk.id)}`} role="group" aria-label={bk.label} {...d.tgt(bk.id)}
              style={target ? { borderColor: color } : undefined}
              onClick={() => { if (target) S.dropInBucket(step, bk.id) }}>
              <button type="button" class="bkhead" disabled={!target}
                aria-label={target ? `In „${bk.label}“ legen` : `${bk.label}, ${inside.length} ${inside.length === 1 ? 'Element' : 'Elemente'}`}
                aria-keyshortcuts={target && i < 9 ? String(i + 1) : undefined}
                onClick={(e) => { e.stopPropagation(); S.dropInBucket(step, bk.id) }}>
                {target && i < 9 && <span class="key desk" aria-hidden="true">{i + 1}</span>}
                <span class="grow">{bk.label}</span>
                <span class="mono muted tnum" style={{ fontSize: '11.5px', fontWeight: 500 }} aria-hidden="true">{inside.length}</span>
              </button>
              <div class="bkitems">
                {inside.length === 0 && <span class="mono faint" style={{ fontSize: '12px' }}>{target ? 'hier ablegen' : 'leer'}</span>}
                {inside.map((id) => {
                  const it = item(id), locked = S.bkLocked.includes(id)
                  return (
                    <button key={id} type="button" class={`bktile ${locked ? 'right' : 'placed'} ${d.srcClass(id, !locked && !S.solved)}`} disabled={locked || S.solved}
                      {...d.src(id, !locked && !S.solved)}
                      aria-label={`${it.text}, in ${bk.label}${locked ? ', richtig' : '. Zurücknehmen'}`}
                      onClick={(e) => { e.stopPropagation(); S.tapBucketItem(id) }}>
                      <span class="grow">{it.text}</span>{locked && <span class="okc mono" aria-hidden="true">✓</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      {!S.solved && wrong.length > 0 && (
        <div class="hint col" role="status" style={{ gap: '4px' }}>
          {wrong.map((it) => <span key={it.id}><span class="badc mono" aria-hidden="true">✗ </span>{it.text}: {it.why ?? 'Gehört woanders hin.'}</span>)}
        </div>
      )}
      {!S.solved && (S.bkAvailable.length > 0 || d.drag !== null) && (
        <div class={`wrap bkpool ${d.tgtClass('pool')}`} role="group" aria-label="Noch einzusortieren" {...d.tgt('pool')}>
          {S.bkAvailable.length === 0 && <span class="droppool mono muted">zurück in den vorrat</span>}
          {S.bkAvailable.map((id, i) => {
            const it = item(id), on = sel === id, bad = S.bkWrong.includes(id)
            return (
              <button key={id} type="button" class={`bktile ${on ? 'sel' : ''} ${bad ? 'wrong' : ''} ${d.srcClass(id, true)}`} aria-pressed={on}
                {...d.src(id, true)}
                style={on ? { borderColor: color, boxShadow: `0 0 0 1px ${color}` } : undefined}
                aria-label={`${it.text}${bad ? ', war falsch' : ''}`}
                aria-keyshortcuts={sel === null && i < 9 ? String(i + 1) : undefined}
                onClick={() => S.tapBucketItem(id)}>
                {sel === null && i < 9 && <span class="key desk" aria-hidden="true">{i + 1}</span>}
                {bad && <span class="badc mono" aria-hidden="true">✗</span>}
                <span>{it.text}</span>
              </button>
            )
          })}
        </div>
      )}
      {S.solved && (
        <Solved explain={step.explain} note={step.note} revealed={S.revealed}>
          {S.revealed && b.items.map((it) => (
            <span key={it.id} style={{ fontSize: '13.5px' }}>
              <span class="mono">{it.text} → {label(it.bucket)}</span>{it.why && <span class="ink2"> · {it.why}</span>}
            </span>
          ))}
        </Solved>
      )}
    </>
  )
}

// MARK: terminal

/** Kommentarzeilen mit „# “ davor */
const comment = (t: string) => t.split('\n').map((l) => `# ${l}`).join('\n')

export function TerminalView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const t = step.terminal!
  const prompt = termPrompt(step)
  const turn = t.turns[S.termTurn]
  const last = turn?.options.find((o) => o.cmd === S.termLast)
  const done = t.turns.slice(0, S.termTurn)
  return (
    <>
      <Header step={step} tag="entdecken · terminal" color={color} />
      {t.intro && <p style={{ margin: 0, fontSize: '15px' }}>{t.intro}</p>}
      <div class={`term ${step.lang ? 'haslang' : ''}`} role="log" aria-label="Terminal" aria-live="polite">
        {step.lang && <span class="langtag mono" aria-label={`Sprache ${step.lang}`}>{step.lang}</span>}
        <div class="termscroll">
          <pre class="termlines mono">
            {done.map((tu, i) => {
              const o = tu.options.find((x) => x.ok)!
              return (
                <span key={i} class="termentry">
                  <span class="tprompt">{prompt}</span> <span class="tcmd">{o.cmd}</span>{'\n'}
                  {o.out !== '' && <>{o.out}{'\n'}</>}
                  {tu.after && <span class="tcomment">{comment(tu.after)}{'\n'}</span>}
                </span>
              )
            })}
            {!S.solved && <><span class="tprompt">{prompt}</span> <span class="tcursor" aria-hidden="true" /></>}
          </pre>
        </div>
      </div>
      {!S.solved && turn && (
        <>
          <div class="col" style={{ gap: '4px' }}>
            <span class="mono muted" style={{ fontSize: '12px' }}>befehl {S.termTurn + 1}/{t.turns.length}</span>
            <span style={{ fontSize: '16px', fontWeight: 600 }}>{turn.task}</span>
          </div>
          <div class="termopts" role="group" aria-label="Befehle">
            {S.termOrder.map((cmd, i) => {
              const bad = S.termWrong.includes(cmd)
              return (
                <button key={cmd} type="button" class={`termopt mono ${bad ? 'wrong' : ''}`} disabled={bad}
                  aria-label={`${cmd}${bad ? ', hilft nicht weiter' : ''}`} aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
                  onClick={() => S.runCommand(step, cmd)}>
                  {i < 9 && <span class="key desk" aria-hidden="true">{i + 1}</span>}
                  <span class="mk" aria-hidden="true">{bad ? '✗' : '›'}</span>
                  <span class="tc">{cmd}</span>
                </button>
              )
            })}
          </div>
          {last && (
            <div class="hint col" role="status" style={{ gap: '8px' }}>
              <span><span class="badc mono" aria-hidden="true">✗ </span>{last.why ?? 'Hilft hier nicht weiter.'}</span>
              <div class="term small"><div class="termscroll"><pre class="termlines mono">
                <span class="tprompt">{prompt}</span> <span class="tcmd">{last.cmd}</span>{last.out !== '' && <>{'\n'}{last.out}</>}
              </pre></div></div>
            </div>
          )}
        </>
      )}
      {S.solved && <Solved explain={step.explain} note={step.note} revealed={S.revealed} />}
    </>
  )
}

// MARK: packet

/** Zeichen je Rasterzeile für Kürzel: Handy, Desktop */
const PER_ROW_MOB = 36, PER_ROW_DESK = 64

export function PacketView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const pk = step.packet!
  const layout = packetLayout(pk)!
  const field = (id: string) => pk.fields.find((f) => f.id === id)!
  const ask = pk.asks[S.pkAsk]
  const lastAsk = S.pkLast ? pk.asks[S.pkLast.ask] : undefined
  const wrong = S.pkWrong ? field(S.pkWrong) : undefined
  const info = S.solved && S.pkInfo ? field(S.pkInfo) : undefined
  const cols = { gridTemplateColumns: `repeat(${pk.width}, minmax(0, 1fr))` }
  const unit = pk.unit ? ` ${pk.unit}` : ''
  return (
    <>
      <Header step={step} tag="entdecken · paket zerlegen" color={color} />
      {lastAsk && !S.solved && (
        <div class="solved" role="status" style={{ background: 'var(--okSoft)' }}>
          <span><span class={`${S.pkLast!.revealed ? 'ink2' : 'okc'} mono`} style={{ fontWeight: 600 }}>{S.pkLast!.revealed ? 'lösung' : '✓ richtig'}</span> · {field(lastAsk.answer).label}</span>
          {lastAsk.why && <span>{lastAsk.why}</span>}
        </div>
      )}
      {!S.solved && ask && (
        <div class="col" style={{ gap: '4px' }} aria-live="polite">
          <span class="mono muted" style={{ fontSize: '12px' }}>frage {S.pkAsk + 1}/{pk.asks.length} · feld antippen</span>
          <span style={{ fontSize: '16px', fontWeight: 600 }}>{ask.q}</span>
        </div>
      )}
      <div class="pkbox">
        {pk.name && <span class="mono" style={{ fontSize: '12.5px', fontWeight: 600 }}>{pk.name}</span>}
        <div class="pkscroll">
          {pk.unit && (
            <div class="pkruler mono tnum" style={cols} aria-hidden="true">
              {packetRuler(pk.width).map((n) => <span key={n} style={{ gridColumn: `${n + 1}` }}>{n}</span>)}
            </div>
          )}
          <div class="pkgrid" style={cols} role="group" aria-label={pk.name ?? 'Paket'}>
            {layout.cells.map((c) => {
              const f = field(c.id)
              const right = S.pkRight.includes(f.id), bad = S.pkWrong === f.id && !S.solved, on = info?.id === f.id
              const show = !pk.hide || right || S.solved
              const size = `${f.span}${unit || ' Spalten'}`
              return (
                <button key={f.id} type="button" class={`pkfield ${right ? 'right' : ''} ${bad ? 'wrong' : ''} ${on ? 'sel' : ''}`}
                  style={{ gridColumn: `${c.col + 1} / span ${c.span}`, gridRow: `${c.row + 1} / span ${c.rows}`, ...(on ? { borderColor: color } : {}) }}
                  title={show ? f.label : undefined} aria-pressed={S.solved ? on : undefined}
                  aria-label={`${show ? f.label : 'Feld'}${f.value ? `: ${f.value}` : ''}, ${size}${right ? ', richtig' : ''}${bad ? ', falsch' : ''}`}
                  onClick={() => S.tapField(step, f.id)}>
                  {show && (
                    <span class="pklabel" aria-hidden="true">
                      <span class="mob">{shortLabel(f.label, f.span, pk.width, PER_ROW_MOB)}</span>
                      <span class="desk">{shortLabel(f.label, f.span, pk.width, PER_ROW_DESK)}</span>
                    </span>
                  )}
                  {f.value !== undefined && <span class="pkval mono" aria-hidden="true">{f.value}</span>}
                  {(right || bad) && <span class={`pkmk mono ${right ? 'okc' : 'badc'}`} aria-hidden="true">{right ? '✓' : '✗'}</span>}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      {wrong && (
        <div class="hint col" role="status" style={{ gap: '4px' }}>
          <span><span class="badc mono" aria-hidden="true">✗ </span>Das ist {wrong.label}.</span>
          {wrong.note && <span class="ink2">{wrong.note}</span>}
        </div>
      )}
      {info && (
        <div class="comment" role="status">
          <strong>{info.label}</strong>{info.value !== undefined && <span class="mono"> · {info.value}</span>}
          {info.note && <span> · {info.note}</span>}
        </div>
      )}
      {S.solved && (
        <Solved explain={step.explain} note={step.note} revealed={S.revealed}>
          {lastAsk?.why && <span>{lastAsk.why}</span>}
          <span class="mono muted" style={{ fontSize: '12px' }}>felder antippen zeigt ihre details</span>
        </Solved>
      )}
    </>
  )
}

// MARK: sim

export function SimView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const s = step.sim!
  const c = s.control
  const n = c.values.length
  const cur = c.values[S.simIdx] ?? ''
  const state = s.states[S.simIdx]
  const unit = c.unit ? ` ${c.unit}` : ''
  const few = n <= 6
  const a = s.ask
  return (
    <>
      <Header step={step} tag="entdecken · simulation" color={color} />
      <div class="subnet sim">
        <div class="col" style={{ gap: '2px' }}>
          <span class="mono muted" style={{ fontSize: '12px' }}>{c.label.toLowerCase()}</span>
          <div class="row base" style={{ gap: '6px' }} aria-live="polite">
            <span class="mono tnum simval">{cur}</span>{c.unit && <span class="muted" style={{ fontSize: '15px' }}>{c.unit}</span>}
          </div>
        </div>
        <div class="col" style={{ gap: '4px' }}>
          <div class="slider row" style={{ gap: '10px' }}>
            <button type="button" class="iconbtn step" aria-label="weniger" disabled={S.simIdx <= 0} onClick={() => S.nudgeSim(step, -1)}>−</button>
            <input type="range" class="grow" min={0} max={n - 1} step={1} value={S.simIdx}
              aria-label={c.label} aria-valuetext={`${cur}${unit}`} aria-keyshortcuts="ArrowLeft ArrowRight"
              style={{ accentColor: color }}
              onInput={(ev) => S.setSim(step, Number((ev.target as HTMLInputElement).value))} />
            <button type="button" class="iconbtn step" aria-label="mehr" disabled={S.simIdx >= n - 1} onClick={() => S.nudgeSim(step, 1)}>+</button>
          </div>
          <div class="simticks row mono faint tnum" aria-hidden="true">
            {few
              ? c.values.map((v, i) => <span key={v} class={i === S.simIdx ? 'on' : ''}>{v}</span>)
              : <><span>{c.values[0]}</span><span>{c.values[n - 1]}</span></>}
          </div>
        </div>
        <div class="col" style={{ gap: '12px' }}>
          {s.metrics.map((m) => {
            const v = state?.values[m.id] ?? ''
            const bar = m.max !== undefined && typeof v === 'number' ? simBar(v, m.max) : undefined
            return (
              <div key={m.id} class="col" style={{ gap: '5px' }}>
                <div class="row base" style={{ gap: '8px', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '14px' }}>{m.label}</span>
                  <span class="mono tnum" style={{ fontSize: '15px', fontWeight: 600 }}>{fmtSim(v)}{m.unit && <span class="muted" style={{ fontWeight: 400 }}> {m.unit}</span>}</span>
                </div>
                {bar !== undefined && (
                  <div class="simbar" role="meter" aria-label={m.label} aria-valuemin={0} aria-valuemax={m.max} aria-valuenow={typeof v === 'number' ? v : undefined}
                    aria-valuetext={`${fmtSim(v)}${m.unit ? ` ${m.unit}` : ''}`}>
                    <i style={{ width: `${bar}%`, background: color }} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {state?.text && <div class="comment">{state.text}</div>}
      </div>
      <div class="col" style={{ gap: '8px' }}>
        <span style={{ fontSize: '16px', fontWeight: 600 }}>{a.q}</span>
        {a.options
          ? a.options.map((o, i) => {
            const on = S.simChoice === o, right = S.solved && o === a.answer
            return (
              <button key={o} type="button" class={`opt ${on && !S.solved ? 'sel' : ''} ${right ? 'right' : ''}`} aria-pressed={on} disabled={S.solved}
                aria-keyshortcuts={i < 9 ? String(i + 1) : undefined} onClick={() => S.chooseSim(step, o)}>
                <span class="key" aria-hidden="true">{i + 1}</span><span class="grow">{o}</span>{right && <span class="okc mono" aria-hidden="true">✓</span>}
              </button>
            )
          })
          : !S.solved && <span class="mono muted" style={{ fontSize: '12px' }}>stell den regler auf die richtige stelle und tipp „prüfen“</span>}
      </div>
      {!S.solved && S.simWrong && <div class="hint" role="status"><span class="badc mono" aria-hidden="true">✗ </span>Noch nicht – probier den Regler aus.</div>}
      {S.solved && (
        <Solved explain={step.explain} note={step.note} revealed={S.revealed}>
          {a.why && <span>{a.why}</span>}
        </Solved>
      )}
    </>
  )
}
