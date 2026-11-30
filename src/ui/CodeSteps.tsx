// Schritte mit Code ab App 0.7.0: fill (Code-Lücke), bugline (Fehler finden), stepper (Schritt für Schritt).
// Code in Monospace mit Zeilennummern, waagerecht scrollbar statt Umbruch, ohne Syntaxfarben.
import type { ComponentChildren } from 'preact'
import type { LessonStep } from '../kernel/content'
import type { SessionModel } from '../kernel/session'
import { codeLines, fillIds, fillParts, stepperChanged } from '../kernel/steps'
import { Header, Solved } from './Steps'
import { useDrag } from './drag'

/** Rahmen für Code: Sprach-Etikett oben rechts, waagerecht scrollbar */
export function CodeBox({ lang, children, label }: { lang?: string; children: ComponentChildren; label?: string }) {
  return (
    <div class={`codebox ${lang ? 'haslang' : ''}`} role="group" aria-label={label ?? 'Code'}>
      {lang && <span class="langtag mono" aria-label={`Sprache ${lang}`}>{lang}</span>}
      <div class="codescroll"><div class="codelines">{children}</div></div>
    </div>
  )
}

/** Inhalt einer Code-Zeile: Markierung, Nummer, Text */
function LineInner({ n, mark, markCls, children }: { n: number; mark?: string; markCls?: string; children: ComponentChildren }) {
  return (
    <>
      <span class={`mk mono ${markCls ?? ''}`} aria-hidden="true">{mark ?? ''}</span>
      <span class="ln mono tnum" aria-hidden="true">{n}</span>
      <span class="lc mono">{children}</span>
    </>
  )
}

// MARK: fill

export function FillView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const f = step.fill!
  const order = fillIds(f.code)
  const marks = S.fillMarks
  const wrong = marks ? order.filter((id) => marks[id] === false) : []
  const hints = wrong.map((id) => ({ id, n: order.indexOf(id) + 1, hint: f.blanks.find((b) => b.id === id)?.hint })).filter((x) => x.hint)
  // Ziehen: Baustein (Quelle = sein Text) auf eine Lücke; geprüfte richtige nehmen nichts an
  const d = useDrag((t, blank) => S.dropTile(step, t, blank), (t, blank) => marks?.[blank] !== true && S.fillVals[blank] !== t)
  return (
    <>
      <Header step={step} tag="entdecken · code-lücke" color={color} />
      <p class="mono muted" style={{ fontSize: '13px', margin: 0 }}>lücke wählen, dann einen baustein antippen, oder ihn in die lücke ziehen · nochmal antippen leert</p>
      <CodeBox lang={step.lang}>
        {codeLines(f.code).map((line, i) => (
          <div key={i} class="cl">
            <LineInner n={i + 1}>
              {fillParts(line).map((part, j) => {
                if ('text' in part) return <span key={j}>{part.text}</span>
                const id = part.blank, v = S.fillVals[id] ?? null, n = order.indexOf(id) + 1
                const ok = marks?.[id] === true, bad = marks?.[id] === false && v === null
                const sel = S.fillSel === id && !S.solved
                return (
                  <button key={j} type="button" class={`blankbox ${v === null ? 'empty' : 'filled'} ${sel ? 'sel' : ''} ${ok ? 'right' : ''} ${bad ? 'wrong' : ''} ${d.tgtClass(id)}`}
                    {...(S.solved || ok ? {} : d.tgt(id))}
                    style={sel ? { borderColor: color, boxShadow: `0 0 0 1px ${color}` } : undefined}
                    disabled={S.solved || ok} aria-pressed={sel}
                    aria-label={`Lücke ${n}: ${v ?? 'leer'}${ok ? ', richtig' : bad ? ', falsch' : ''}`}
                    onClick={() => S.tapBlank(id)}>
                    {v ?? '   '}{ok && <span class="okc"> ✓</span>}{bad && <span class="badc">✗</span>}
                  </button>
                )
              })}
            </LineInner>
          </div>
        ))}
      </CodeBox>
      {!S.solved && wrong.length > 0 && (
        <div class="hint col" role="status" style={{ gap: '4px' }}>
          <span>Noch nicht: {wrong.length === 1 ? '1 Lücke stimmt' : `${wrong.length} Lücken stimmen`} nicht.</span>
          {hints.map((h) => <span key={h.id} class="ink2">Lücke {h.n}: {h.hint}</span>)}
        </div>
      )}
      {!S.solved && (
        <div class="wrap" role="group" aria-label="Bausteine">
          {f.tiles.map((t, i) => (
            <button key={t} type="button" class={`token ${d.srcClass(t, true)}`} {...d.src(t, true)}
              onClick={() => S.tapTile(step, t)} aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}>
              {i < 9 && <span class="key desk" aria-hidden="true">{i + 1}</span>}{t}
            </button>
          ))}
        </div>
      )}
      {S.solved && <Solved explain={step.explain} note={step.note} revealed={S.revealed} />}
    </>
  )
}

// MARK: bugline

export function BuglineView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const b = step.bugline!
  const last = S.bugWrong[S.bugWrong.length - 1]
  return (
    <>
      <Header step={step} tag="entdecken · fehler finden" color={color} />
      <CodeBox lang={step.lang} label="Code, Zeilen zum Antippen">
        {codeLines(b.code).map((line, i) => {
          const n = i + 1
          const right = S.solved && n === b.answer, wrong = S.bugWrong.includes(n) && !right, sel = S.bugSel === n && !S.solved
          return (
            <button key={i} type="button" class={`cl line ${sel ? 'sel' : ''} ${right ? 'right' : ''} ${wrong ? 'wrong' : ''}`}
              style={sel ? { boxShadow: `inset 3px 0 0 ${color}` } : undefined}
              disabled={S.solved} aria-pressed={sel} data-line={n}
              aria-label={`Zeile ${n}: ${line.trim() || 'leer'}${right ? ', fehlerhaft' : wrong ? ', in Ordnung' : ''}`}
              aria-keyshortcuts="ArrowUp ArrowDown"
              onClick={() => S.selectLine(n)}>
              <LineInner n={n} mark={right ? '✓' : wrong ? '✗' : sel ? '›' : undefined} markCls={right ? 'okc' : wrong ? 'badc' : undefined}>{line || ' '}</LineInner>
            </button>
          )
        })}
      </CodeBox>
      {!S.solved && last !== undefined && (
        <div class="hint" role="status">Zeile {last}: {b.notes?.[String(last)] ?? 'Diese Zeile ist in Ordnung.'}</div>
      )}
      {S.solved && (
        <Solved explain={step.explain} note={step.note} revealed={S.revealed}>
          <span>Der Fehler steckt in Zeile {b.answer}.</span>
          {b.fix && (
            <span class="col" style={{ gap: '4px' }}>
              <span class="muted" style={{ fontSize: '13px' }}>So stimmt es:</span>
              <span class="fixline mono">{b.fix}</span>
            </span>
          )}
        </Solved>
      )}
    </>
  )
}

// MARK: stepper

export function StepperView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const s = step.stepper!
  const f = s.frames[S.frame]!
  const changed = stepperChanged(step, S.frame)
  const asking = S.stepperAsking
  const answered = f.ask && S.frameAnswered.has(S.frame)
  const hasStack = s.frames.some((x) => x.stack !== undefined)
  const stack = [...(f.stack ?? [])].reverse()
  const done = S.stepperDone(step)
  return (
    <>
      <Header step={step} tag="entdecken · schritt für schritt" color={color} />
      <div class="row mono muted" style={{ fontSize: '12px' }}>
        <span class="grow">{asking ? 'welchen wert hat ' + f.ask!.var + '?' : f.line !== undefined ? `zeile ${f.line}` : 'zustand'}</span>
        <span class="tnum">schritt {S.frame + 1}/{s.frames.length}</span>
      </div>
      {s.code !== undefined && (
        <CodeBox lang={step.lang}>
          {codeLines(s.code).map((line, i) => {
            const cur = f.line === i + 1
            return (
              <div key={i} class={`cl ${cur ? 'cur' : ''}`} aria-current={cur ? 'step' : undefined}
                style={cur ? { background: `color-mix(in srgb, ${color} 14%, transparent)`, boxShadow: `inset 3px 0 0 ${color}` } : undefined}>
                <LineInner n={i + 1} mark={cur ? '▶' : undefined}>{line || ' '}</LineInner>
              </div>
            )
          })}
        </CodeBox>
      )}
      <div class={hasStack ? 'stepgrid' : ''}>
        <table class="vars">
          <thead><tr><th scope="col">Variable</th><th scope="col">Wert</th></tr></thead>
          <tbody>
            {s.vars.map((v) => {
              const ask = asking && f.ask!.var === v
              const hi = changed.has(v) && !ask
              return (
                <tr key={v} class={hi ? 'changed' : ''}>
                  <th scope="row" class="mono">{v}</th>
                  <td class="mono tnum" style={hi ? { color } : ask ? { color } : undefined}>
                    {ask ? '?' : f.values[v]}{hi && <span class="sr"> (geändert)</span>}
                    {hi && <span class="chg" aria-hidden="true" style={{ background: color }} />}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {hasStack && (
          <div class="stack" aria-label="Aufrufstapel">
            <span class="mono muted" style={{ fontSize: '11.5px' }}>aufrufstapel</span>
            {stack.length === 0 && <span class="mono faint" style={{ fontSize: '12px' }}>leer</span>}
            {stack.map((x, i) => <span key={i} class={`frame mono ${i === 0 ? 'top' : ''}`} style={i === 0 ? { borderColor: color } : undefined}>{x}</span>)}
          </div>
        )}
      </div>
      {f.text && <div class="comment ink2" aria-live="polite">{f.text}</div>}
      {f.ask && (
        <div class="infopanel col" style={{ gap: '8px', background: answered ? 'var(--okSoft)' : undefined }}>
          <span class="mono" style={{ fontSize: '12px', color: answered ? 'var(--ok)' : color }}>{answered ? (S.revealed ? 'lösung' : '✓ richtig') : 'frage'}</span>
          <span style={{ fontSize: '16px', fontWeight: 600 }}>Welchen Wert hat <code class="inl">{f.ask.var}</code> jetzt?</span>
          {!answered && (
            <div class="wrap" role="group" aria-label="Werte">
              {f.ask.options.map((o, i) => {
                const bad = S.frameWrong.includes(o)
                return (
                  <button key={o} type="button" class={`token ${bad ? 'wrong' : ''}`} disabled={bad} aria-keyshortcuts={String(i + 1)}
                    aria-label={bad ? `${o}, falsch` : o} onClick={() => S.pickValue(step, o)}>
                    <span class="key desk" aria-hidden="true">{i + 1}</span>{o}{bad && <span class="badc"> ✗</span>}
                  </button>
                )
              })}
            </div>
          )}
          {answered && <span class="ink2" style={{ fontSize: '14px' }}><code class="inl">{f.ask.var}</code> = <code class="inl">{f.ask.answer}</code>{f.ask.why ? ` · ${f.ask.why}` : ''}</span>}
          {!answered && S.frameWrong.length > 0 && <span class="hint" role="status">Noch nicht – rechne die Zeile nach.</span>}
          {S.canReveal && (
            <div><button type="button" class="btn outline small" onClick={() => S.reveal()}>Lösung zeigen</button></div>
          )}
        </div>
      )}
      {done && <Solved explain={step.explain} note={step.note} label="✓ durchgespielt" />}
    </>
  )
}
