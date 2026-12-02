// Session-Bildschirm: Lektion, Wiederholung, Einstufung (SessionView.swift)
import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { Fmt, Q, type LessonStep, type Question } from '../kernel/content'
import { Engine } from '../kernel/engine'
import { isCheck, type SessionModel, type Step } from '../kernel/session'
import { useE, useTint } from './ctx'
import { BrandMark, Btn, Callout, CodeBlock, FbText, Foot, H2, Hairline, Icon, Label2, Note, Tag2, Week } from './bits'
import { DeviceGlyph } from './Devices'
import { TopologyView } from './Topology'
import { EstimateView, MatchView, SequenceView, SortView, SubnetView, TraceView } from './Steps'
import { BuglineView, FillView, StepperView } from './CodeSteps'
import { GitgraphView } from './GitGraph'
import { BucketsView, PacketView, SimView, TerminalView } from './Steps08'
import { leaveSession } from './router'

export function SessionView() {
  const E = useE(), tint = useTint()
  const S = E.session!
  const color = tint(E.colorOfSession(S))
  const scroller = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => { scroller.current?.scrollTo(0, 0); root.current?.scrollTo?.(0, 0) }, [S.i])
  // Große Schrift: Die Session scrollt als Ganzes (theme.css), die Rückmeldung nach dem Prüfen ins Bild holen
  useEffect(() => {
    const r = root.current
    if (!r || !S.checked || r.scrollHeight <= r.clientHeight) return
    r.querySelector<HTMLElement>('.foot')?.scrollIntoView?.({ block: 'start' })
  }, [S.checked, S.i])
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => onSessionKey(E, e, root.current)
    document.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey) }
  }, [])
  const addon = S.kind === 'lesson' ? E.C.addonOf(S.section) : undefined
  const total = S.steps.length, n = Math.min(S.i + 1, total)
  const wide = !S.atEnd && (S.current?.t === 'topology' || S.current?.t === 'trace')
  return (
    <div class={wide ? 'session wide' : 'session'} role="dialog" aria-modal="true" aria-label="Session" ref={root}>
      <div class="top">
        <div class="column">
          <button type="button" class="iconbtn" aria-label="Session beenden" title="Session beenden (Esc)" onClick={() => leaveSession(E)}>{Icon.close()}</button>
          <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={S.atEnd ? total : S.i}>
            <i style={{ width: `${S.progress * 100}%`, background: color }} />
          </div>
          <span class="count">{S.atEnd ? 'fertig' : `${Fmt.pad(n)}/${Fmt.pad(total)}`}</span>
        </div>
        {addon?.brand && <div class="column" style={{ paddingBottom: '6px' }}><BrandMark addon={addon} size={13} color={color} /></div>}
      </div>
      <div class="scroll" ref={scroller}>
        <div class="column content">
          {S.kind === 'showcase' && !S.atEnd && <ShowcaseTag S={S} color={color} />}
          <Content S={S} color={color} />
        </div>
      </div>
      <FootView S={S} />
    </div>
  )
}

/**
 * Tastatur in der Session: 1–9 wählt eine Antwort, Enter löst den Hauptknopf unten aus (Prüfen, Weiter …),
 * Escape verlässt die Session mit Rückfrage. Steht der Fokus auf einem anderen Knopf, bleibt Enter dessen Klick.
 * sort: ↑/↓ verschiebt den gewählten Eintrag. subnet: ←/→ ändert das Präfix. trace: Enter ist „Nächster Schritt“.
 */
export function onSessionKey(E: Engine, e: KeyboardEvent, root: HTMLElement | null) {
  const S = E.session
  if (!S || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
  const t = e.target instanceof HTMLElement ? e.target : null
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
  if (e.key === 'Escape') { e.preventDefault(); leaveSession(E); return }
  const st = S.current
  if (st?.t === 'sort' && S.sortSel !== null && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault(); S.moveSort(S.sortSel, e.key === 'ArrowUp' ? -1 : 1); return
  }
  if (st?.t === 'subnet' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault(); S.setPrefix(st.p, S.prefix + (e.key === 'ArrowLeft' ? -1 : 1)); return
  }
  if (st && onNewStepKey(S, st, e)) { e.preventDefault(); return }
  if (/^[1-9]$/.test(e.key)) {
    if (!st || S.checked || !S.question(st)) return
    const idx = S.perm[Number(e.key) - 1]
    if (idx !== undefined) { e.preventDefault(); S.select(idx) }
    return
  }
  if (e.key === 'Enter') {
    const btn = t?.closest('button')
    // Ein gerade gesperrter Knopf (gelöster Schritt) hält Enter nicht fest
    if (btn && !btn.disabled && !btn.matches('.opt, .token')) return
    // Zurück und Lösung zeigen (.alt) löst Enter nie aus
    const foot = [...(root?.querySelectorAll<HTMLButtonElement>('.foot .btn:not(.alt)') ?? [])].filter((b) => !b.disabled)
    const main = foot[foot.length - 1]
    if (main) { e.preventDefault(); main.click() }
  }
}

/**
 * Tasten der Schritte ab 0.7.0. fill: 1–9 setzt Baustein n ein, ←/→ wechselt die Lücke, Rücktaste leert sie.
 * bugline: ↑/↓ wählt die Zeile. stepper: 1–4 wählt den Wert, ←/→ blättert. gitgraph: 1–4 wählt ein Ergebnis.
 * sequence: 1–9 legt Nachricht n aus dem Vorrat, Rücktaste nimmt die zuletzt gelegte zurück. estimate: ←/→ ein Rastschritt.
 * Ab 0.8.0: buckets: 1–9 wählt Kachel n aus dem Vorrat, mit gewählter Kachel legt 1–4 sie in Kategorie n.
 * terminal: 1–4 führt Befehl n aus. sim: ←/→ bewegt den Regler, 1–4 wählt eine Antwort. packet: Tab und Enter auf den Feldern.
 * Gibt true zurück, wenn die Taste verbraucht ist.
 */
function onNewStepKey(S: SessionModel, st: Step, e: KeyboardEvent): boolean {
  if (!('p' in st)) return false
  const p = st.p, k = e.key, digit = /^[1-9]$/.test(k) ? Number(k) - 1 : -1
  switch (st.t) {
    case 'fill': {
      const t = p.fill?.tiles[digit]
      if (t !== undefined) { S.tapTile(p, t); return true }
      if (k === 'ArrowLeft' || k === 'ArrowRight') { S.moveBlank(p, k === 'ArrowLeft' ? -1 : 1); return true }
      if (k === 'Backspace' || k === 'Delete') { S.clearBlank(); return true }
      return false
    }
    case 'bugline':
      if (k === 'ArrowUp' || k === 'ArrowDown') { S.moveLine(p, k === 'ArrowUp' ? -1 : 1); return true }
      return false
    case 'stepper': {
      const o = p.stepper?.frames[S.frame]?.ask?.options[digit]
      if (o !== undefined && S.stepperAsking) { S.pickValue(p, o); return true }
      if (k === 'ArrowLeft' || k === 'ArrowRight') { S.goFrame(p, k === 'ArrowLeft' ? -1 : 1); return true }
      return false
    }
    case 'gitgraph': {
      const id = S.gitOrder[digit]
      if (id !== undefined) { S.pickGraph(id); return true }
      return false
    }
    case 'sequence': {
      const id = S.seqAvailable[digit]
      if (id !== undefined) { S.placeMessage(id); return true }
      if (k === 'Backspace' || k === 'Delete') { const last = S.seqPlaced[S.seqPlaced.length - 1]; if (last) S.unplaceMessage(last); return true }
      return false
    }
    case 'estimate':
      if (k === 'ArrowLeft' || k === 'ArrowRight') { S.nudgeEstimate(p, k === 'ArrowLeft' ? -1 : 1); return true }
      return false
    case 'buckets': {
      if (digit < 0) return false
      if (S.bkSel !== null) { const b = p.buckets?.buckets[digit]; if (b) S.dropInBucket(p, b.id); return true }
      const id = S.bkAvailable[digit]
      if (id !== undefined) { S.tapBucketItem(id); return true }
      return false
    }
    case 'terminal': {
      const cmd = S.termOrder[digit]
      if (cmd !== undefined) { S.runCommand(p, cmd); return true }
      return false
    }
    case 'sim': {
      if (k === 'ArrowLeft' || k === 'ArrowRight') { S.nudgeSim(p, k === 'ArrowLeft' ? -1 : 1); return true }
      const o = p.sim?.ask.options?.[digit]
      if (o !== undefined) { S.chooseSim(p, o); return true }
      return false
    }
    default: return false
  }
}

function Content({ S, color }: { S: SessionModel; color: string }) {
  if (S.atEnd) return S.kind === 'placement' ? <PlacementResults S={S} /> : S.kind === 'showcase' ? <ShowcaseEnd S={S} /> : <Results S={S} />
  const st = S.current!
  switch (st.t) {
    case 'cardSearch': case 'doubling': case 'name': return <ExploreView S={S} step={st.p} color={color} />
    case 'topology': return <TopologyView S={S} step={st.p} color={color} />
    case 'sort': return <SortView S={S} step={st.p} color={color} />
    case 'match': return <MatchView S={S} step={st.p} color={color} />
    case 'subnet': return <SubnetView S={S} step={st.p} color={color} />
    case 'trace': return <TraceView S={S} step={st.p} color={color} />
    case 'fill': return <FillView S={S} step={st.p} color={color} />
    case 'bugline': return <BuglineView S={S} step={st.p} color={color} />
    case 'stepper': return <StepperView S={S} step={st.p} color={color} />
    case 'gitgraph': return <GitgraphView S={S} step={st.p} color={color} />
    case 'sequence': return <SequenceView S={S} step={st.p} color={color} />
    case 'estimate': return <EstimateView S={S} step={st.p} color={color} />
    case 'buckets': return <BucketsView S={S} step={st.p} color={color} />
    case 'terminal': return <TerminalView S={S} step={st.p} color={color} />
    case 'packet': return <PacketView S={S} step={st.p} color={color} />
    case 'sim': return <SimView S={S} step={st.p} color={color} />
    case 'offer': return <Offer S={S} />
    default: return <QuestionBody S={S} st={st} color={color} />
  }
}

/** Rundgang: welcher Schritttyp, woher das Beispiel stammt */
function ShowcaseTag({ S, color }: { S: SessionModel; color: string }) {
  const E = useE()
  const it = S.showcase[S.i]
  if (!it) return null
  const sec = E.C.sections[it.section]
  return (
    <div class="stack6" style={{ marginBottom: '14px' }}>
      <Tag2 text={`Rundgang · ${it.label} · ${it.type}`} color={color} />
      <div class="row" style={{ gap: '12px', alignItems: 'center' }}>
        <div class="grow"><Note text={`Beispiel aus ${sec?.name ?? it.section} · Lektion ${Fmt.pad(it.lesson + 1)}`} /></div>
        <Btn s="outline" small full={false} onClick={() => S.next()}>{S.i + 1 < S.steps.length ? 'Überspringen' : 'Beenden'}</Btn>
      </div>
    </div>
  )
}

function ShowcaseEnd({ S }: { S: SessionModel }) {
  return (
    <div class="stack6">
      <H2 size={24} t="Rundgang beendet" />
      <p class="lead">{S.steps.length === 1 ? 'Ein Schritttyp' : `${S.steps.length} Schritttypen`} angesehen. Der Lernstand ist unverändert.</p>
    </div>
  )
}

function Offer({ S }: { S: SessionModel }) {
  const E = useE()
  const known = E.placeResult(S.section, S.lessonIndex) === 'known'
  const text = !S.canSkip
    ? (known
      ? 'Laut Einstufung kennst du diese Lektion. Ihre Konzepte sind schon für eine Wiederholung eingeplant. In Basic-Abschnitten gehst du trotzdem alle Schritte durch, das festigt die Grundlagen.'
      : 'In Basic-Abschnitten gehst du alle Schritte durch, auch die zum Ausprobieren. Das festigt die Grundlagen.')
    : known
      ? 'Laut Einstufung kennst du diese Lektion. Ihre Konzepte sind schon für eine Wiederholung eingeplant. Du kannst sie trotzdem ganz durchgehen oder direkt zu den Abfragen springen.'
      : 'Du kannst den Teil zum Ausprobieren überspringen und direkt zu den Abfragen gehen. Richtige Antworten starten dann eine Stufe höher.'
  return (
    <>
      <Tag2 text="Aus deiner Einstufung" color="var(--muted)" />
      <H2 t={known ? 'Das kennst du schon' : 'Einiges davon kennst du schon'} />
      <p class="lead">{text}</p>
    </>
  )
}

// MARK: Fuß

function FootView({ S }: { S: SessionModel }) {
  const E = useE()
  if (S.atEnd) return <Foot><Btn onClick={() => E.endSession()}>{S.kind === 'showcase' ? 'Fertig' : 'Zum Pfad'}</Btn></Foot>
  const st = S.current!
  switch (st.t) {
    case 'topology': case 'cardSearch': case 'doubling': case 'name': {
      if (st.t === 'topology' && st.p.ask && S.topologyExplored(st.p) && !S.askStarted) {
        const p = st.p
        return <Foot><Btn onClick={() => S.startAsk(p)}>Zur Frage</Btn></Foot>
      }
      const label = S.exploreReady ? 'Weiter'
        : st.t === 'doubling' ? 'Erst verdoppeln'
          : st.t === 'topology' ? (st.p.ask && S.askStarted ? 'Erst das Gerät antippen' : 'Erst die Geräte erkunden')
            : 'Erst die Karte finden'
      return <Foot><Btn disabled={!S.exploreReady} onClick={() => S.next()}>{label}</Btn></Foot>
    }
    case 'sort': case 'match': case 'subnet': case 'trace': {
      if (S.exploreReady) return <Foot><Btn onClick={() => S.next()}>Weiter</Btn></Foot>
      const p = st.p
      switch (st.t) {
        case 'sort': return <Foot><Btn onClick={() => S.checkSort(p)}>Prüfen</Btn></Foot>
        case 'match': return <Foot><Btn disabled={!S.matchComplete} onClick={() => S.checkMatch()}>{S.matchComplete ? 'Prüfen' : 'Erst alle zuordnen'}</Btn></Foot>
        case 'subnet': return p.subnetAsk
          ? <Foot><Btn onClick={() => S.checkSubnet(p)}>Prüfen</Btn></Foot>
          : <Foot><Btn disabled onClick={() => S.next()}>Erst den Regler bewegen</Btn></Foot>
        default: return <Foot><Btn disabled={S.hopNeedsAnswer} onClick={() => S.nextHop(p)}>{S.hopNeedsAnswer ? 'Erst das Gerät antippen' : 'Nächster Schritt'}</Btn></Foot>
      }
    }
    case 'stepper': {
      const p = st.p
      const back = <Btn s="outline" cls="alt" disabled={S.frame === 0} onClick={() => S.goFrame(p, -1)}>Zurück</Btn>
      if (S.exploreReady) return <Foot><div class="btnrow">{back}<Btn onClick={() => S.next()}>Weiter</Btn></div></Foot>
      return (
        <Foot><div class="btnrow">{back}
          <Btn disabled={S.stepperAsking} onClick={() => S.goFrame(p, 1)}>{S.stepperAsking ? 'Erst den Wert wählen' : 'Nächster Schritt'}</Btn>
        </div></Foot>
      )
    }
    case 'fill': case 'bugline': case 'gitgraph': case 'sequence': case 'estimate':
    case 'buckets': case 'terminal': case 'packet': case 'sim': {
      if (S.exploreReady) return <Foot><Btn onClick={() => S.next()}>Weiter</Btn></Foot>
      const p = st.p
      let main
      switch (st.t) {
        case 'fill': main = <Btn disabled={!S.fillComplete} onClick={() => S.checkFill(p)}>{S.fillComplete ? 'Prüfen' : 'Erst alle Lücken füllen'}</Btn>; break
        case 'bugline': main = <Btn disabled={S.bugSel === null} onClick={() => S.checkLine(p)}>{S.bugSel !== null ? 'Prüfen' : 'Erst eine Zeile antippen'}</Btn>; break
        case 'gitgraph': main = p.gitgraph?.options
          ? <Btn disabled={S.gitPick === null} onClick={() => S.checkGraph(p)}>{S.gitPick !== null ? 'Prüfen' : 'Erst ein Ergebnis wählen'}</Btn>
          : <Btn onClick={() => S.runGraph(p)}>Ausführen</Btn>
          break
        case 'sequence': main = <Btn disabled={!S.seqComplete} onClick={() => S.checkSequence(p)}>{S.seqComplete ? 'Prüfen' : 'Erst alle Nachrichten legen'}</Btn>; break
        case 'buckets': main = <Btn disabled={!S.bucketsComplete} onClick={() => S.checkBuckets(p)}>{S.bucketsComplete ? 'Prüfen' : 'Erst alles einsortieren'}</Btn>; break
        case 'terminal': main = <Btn disabled onClick={() => {}}>Erst den richtigen Befehl wählen</Btn>; break
        case 'packet': main = <Btn disabled onClick={() => {}}>Erst das Feld antippen</Btn>; break
        case 'sim': main = <Btn disabled={!S.canCheckSim(p)} onClick={() => S.checkSim(p)}>{S.canCheckSim(p) ? 'Prüfen' : 'Erst eine Antwort wählen'}</Btn>; break
        default: main = <Btn onClick={() => S.checkEstimate(p)}>Prüfen</Btn>
      }
      return <Foot>{S.canReveal ? <div class="btnrow"><Btn s="outline" cls="alt" onClick={() => S.reveal()}>Lösung zeigen</Btn>{main}</div> : main}</Foot>
    }
    case 'offer':
      if (!S.canSkip) return <Foot><Btn onClick={() => S.next()}>Weiter</Btn></Foot>
      return <Foot><div class="btnrow"><Btn s="outline" onClick={() => S.next()}>Alles machen</Btn><Btn onClick={() => S.skipExplore()}>Zu den Abfragen</Btn></div></Foot>
    case 'cp':
      return <Foot><div class="btnrow"><Btn s="outline" onClick={() => S.cpAnswer(true)}>Weiß ich nicht</Btn><Btn disabled={S.sel === null} onClick={() => S.cpAnswer(false)}>Weiter</Btn></div></Foot>
    default:
      return <QuestionFoot S={S} st={st} />
  }
}

function QuestionFoot({ S, st }: { S: SessionModel; st: Step }) {
  const q = S.question(st)
  if (!q) return null
  if (!S.checked) {
    return (
      <Foot>
        {isCheck(st)
          ? <div class="btnrow"><Btn s="outline" onClick={() => S.unknown()}>Weiß ich nicht</Btn><Btn disabled={!S.canCheck} onClick={() => S.check()}>Prüfen</Btn></div>
          : <Btn disabled={!S.canCheck} onClick={() => S.check()}>Prüfen</Btn>}
      </Foot>
    )
  }
  if (isCheck(st)) {
    if (S.ok && !S.canSkip) {
      return (
        <Foot kind="ok">
          <div class="verdict okc">✓ Richtig, das kennst du schon</div>
          <FbText t={q.explain + ' In Basic-Abschnitten gehst du trotzdem alle Schritte durch. Das festigt die Grundlagen.'} />
          <Btn s="ok" onClick={() => S.next()}>Weiter</Btn>
        </Foot>
      )
    }
    if (S.ok) {
      return (
        <Foot kind="ok">
          <div class="verdict okc">✓ Richtig, das kennst du schon</div>
          <FbText t={q.explain + ' Du kannst das Entdecken überspringen. Die Abfragen kommen trotzdem, und richtige Antworten starten dann eine Stufe höher.'} />
          <div class="btnrow"><Btn s="outline" onClick={() => S.next()}>Alles machen</Btn><Btn s="ok" onClick={() => S.skipExplore()}>Überspringen</Btn></div>
        </Foot>
      )
    }
    return (
      <Foot kind="info">
        <div class="verdict">Kein Problem</div>
        <FbText t="Genau das baust du in den nächsten Minuten selbst auf. Am Ende kannst du diese Frage beantworten." />
        <Btn onClick={() => S.next()}>Los geht’s</Btn>
      </Foot>
    )
  }
  const ok = S.ok === true
  const isQ = st.t === 'q', retry = st.t === 'q' && st.retry
  const sched = !isQ ? null : S.lastGraded !== null ? `Nächste Abfrage in ${Fmt.days(S.lastGraded)}` : retry ? 'Sitzt besser. Die Planung bleibt bei morgen.' : null
  const why = !ok ? Q.why(q, S.sel) : undefined
  const right = Q.rightText(q)
  return (
    <Foot kind={ok ? 'ok' : 'bad'}>
      <div class={`verdict ${ok ? 'okc' : 'badc'}`}>{ok ? '✓ Richtig' : '✗ Nicht ganz'}</div>
      {/* Antworttext ohne Mono-Kasten, nur bei Mono-Optionen (Code) in Mono */}
      {!ok && <p class="fb">Richtig wäre: <span class={q.mono ? 'right mono' : 'right'}>{right}</span></p>}
      {/* Die gewählte Option ist oben schon rot markiert, darum hier nur der Grund */}
      {!ok && why && <FbText t={why} />}
      {/* Nach „Richtig wäre: …“ nicht dieselbe Antwort noch einmal als Erklärung */}
      {q.explain && !(!ok && sameText(q.explain, right)) && <FbText t={q.explain} />}
      {!ok && isQ && <div class="sched">Kommt in dieser Session nochmal, anders gefragt.</div>}
      {ok && sched && <div class="sched">{sched}</div>}
      <Btn s={ok ? 'ok' : 'bad'} onClick={() => S.next()}>Weiter</Btn>
    </Foot>
  )
}

/** Gleicher Text bis auf Leerraum, Schlusspunkt und Groß-/Kleinschreibung */
export function sameText(a: string, b: string): boolean {
  const norm = (s: string) => s.trim().replace(/[.!]+$/, '').toLowerCase()
  return norm(a) === norm(b)
}

// MARK: Fragen

function QuestionBody({ S, st, color }: { S: SessionModel; st: Step; color: string }) {
  const E = useE()
  const q = S.question(st)
  if (!q) return null
  const code = E.C.codeFor(q.codeRef)
  let tag: ComponentChildren = null
  switch (st.t) {
    case 'cp': tag = <Tag2 text={`Einstufung · Frage ${st.i + 1}/${S.steps.length} · Lektion ${Fmt.pad((q.lesson ?? 0) + 1)}`} color="var(--muted)" />; break
    case 'check': tag = <Tag2 text="Einstufung · wird nicht bewertet" color="var(--muted)" />; break
    case 'predict': tag = <Tag2 text="Vorhersage" color={color} />; break
    case 'q':
      tag = st.retry ? <Tag2 text="Nochmal · anders gefragt" color="var(--bad)" />
        : st.review ? <Tag2 text={`Wiederholung · ${E.C.section(E.C.atom(st.atom).topic).name}`} color="var(--warn)" />
          : <Tag2 text={q.kind === 'transfer' ? 'Abfrage · anwenden' : 'Abfrage'} color={color} />
      break
  }
  return (
    <>
      {tag}
      {isCheck(st) && (
        <>
          <H2 t="Weißt du das schon?" />
          <p class="lead">Wenn ja, überspringst du den Entdecken-Teil und gehst direkt zu den Abfragen.</p>
        </>
      )}
      {q.image && <div class="glyphbox"><DeviceGlyph kind={q.image} accent={color} /></div>}
      <H2 t={q.prompt} size={isCheck(st) ? 18 : 21} />
      {code && <CodeBlock code={code} />}
      {q.type === 'fill' ? <Fill S={S} q={q} color={color} /> : <Options S={S} q={q} />}
    </>
  )
}

function Options({ S, q }: { S: SessionModel; q: Question }) {
  const opts = Q.options(q), ans = Q.answerIndex(q)
  return (
    <div class="opts" role="radiogroup">
      {S.perm.map((i, pos) => {
        const selected = S.sel === i
        const right = S.checked && i === ans
        const wrong = S.checked && selected && i !== ans
        const cls = ['opt', q.mono ? 'mono' : '', right ? 'right' : wrong ? 'wrong' : selected ? 'sel' : ''].filter(Boolean).join(' ')
        return (
          <button key={i} type="button" role="radio" aria-checked={selected} class={cls} disabled={S.checked} onClick={() => S.select(i)}
            aria-keyshortcuts={pos < 9 ? String(pos + 1) : undefined}>
            {pos < 9 && <span class="key desk" aria-hidden="true">{pos + 1}</span>}
            <span class="grow">{opts[i]}</span>
          </button>
        )
      })}
    </div>
  )
}

function Fill({ S, q, color }: { S: SessionModel; q: Question; color: string }) {
  const parts = (q.sentence ?? '').split('___')
  const tokens = Q.options(q)
  const blank = S.sel !== null && S.sel >= 0 ? tokens[S.sel] : '      '
  const c = S.checked ? (S.ok ? 'var(--ok)' : 'var(--bad)') : 'var(--ink)'
  return (
    <>
      <p class="sentence">
        {parts[0] ?? ''}
        <span class="blank" style={{ color: S.checked ? c : color, textDecorationColor: color }}> {blank} </span>
        {parts.length > 1 ? parts[1] : ''}
      </p>
      <div class="wrap">
        {S.perm.map((i, pos) => (
          <button key={i} type="button" class={`token ${S.sel === i ? 'used' : ''}`} disabled={S.checked} onClick={() => S.select(i)}
            aria-keyshortcuts={pos < 9 ? String(pos + 1) : undefined}>
            {pos < 9 && <span class="key desk" aria-hidden="true">{pos + 1}</span>}{tokens[i]}
          </button>
        ))}
      </div>
    </>
  )
}

// MARK: Entdecken

function ExploreView({ S, step, color }: { S: SessionModel; step: LessonStep; color: string }) {
  const header = (tag: string) => (
    <>
      <Tag2 text={tag} color={color} />
      {step.title && <H2 t={step.title} />}
      {step.lead && <p class="lead">{step.lead}</p>}
    </>
  )
  const cols = S.count <= 8 ? 4 : 5
  const card = (label: string, o: { up: boolean; hit: boolean; out: boolean; hint?: string; disabled: boolean; aria: string; onClick: () => void }) => (
    <button type="button" class={`pcard ${o.up ? 'up' : ''} ${o.hit ? 'hit' : ''} ${o.out ? 'out' : ''}`} disabled={o.disabled} aria-label={o.aria} onClick={o.onClick}>
      <span class="v">{label}</span>
      {o.hint && <span class="h">{o.hint}</span>}
    </button>
  )
  const gameHead = (target: number, counter: string) => (
    <div class="row base">
      <span class="grow"><span class="muted fs-body">Gesucht </span><span class="mono fs-body" style={{ fontSize: '1.0625rem', fontWeight: 600 }}>{target}</span></span>
      <span class="mono muted tnum fs-foot">{counter}</span>
    </div>
  )

  if (step.type === 'explore.cardSearch' && step.sorted !== true) {
    const n = S.upUnsorted.length, total = S.count, t = S.target
    return (
      <>
        {header('Entdecken')}
        {gameHead(t, `${n} aufgedeckt`)}
        <div class="cards" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {S.cards.map((v, i) => {
            const up = S.upUnsorted.includes(i)
            return <div key={i}>{card(up ? String(v) : '?', { up, hit: up && v === t, out: false, disabled: up || S.found, aria: up ? String(v) : 'verdeckte Karte', onClick: () => S.flipUnsorted(i) })}</div>
          })}
        </div>
        {S.found && (
          <Callout>
            {n === total
              ? <><b>Alle {total} aufgedeckt.</b> Das ist der schlimmste Fall: Die {t} lag ganz hinten.</>
              : <><b>Gefunden nach {n} Karte{n > 1 ? 'n' : ''}.</b> Das war Glück. Im schlimmsten Fall liegt die {t} ganz hinten, dann brauchst du alle {total}.</>}
            {' '}Bei gemischten Karten hilft dir keine aufgedeckte Karte bei der nächsten.
          </Callout>
        )}
      </>
    )
  }
  if (step.type === 'explore.cardSearch') {
    const f = S.flips, left = S.found ? 1 : S.hi - S.lo + 1, mx = S.maxTries
    return (
      <>
        {header('Entdecken')}
        {gameHead(S.target, `${f} versuch${f === 1 ? '' : 'e'} · ${left} möglich`)}
        <div class="cards" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {S.cards.map((v, i) => {
            const u = S.upSorted[i]
            const out = u === undefined && (i < S.lo || i > S.hi)
            return (
              <div key={i}>{card(u !== undefined ? String(v) : '?', {
                up: u !== undefined, hit: u === 'hit', out: out && !S.found,
                hint: u === 'higher' ? 'höher ›' : u === 'lower' ? '‹ tiefer' : undefined,
                disabled: u !== undefined || out || S.found, aria: u !== undefined ? String(v) : out ? 'ausgeschlossen' : 'verdeckte Karte',
                onClick: () => S.flipSorted(i),
              })}</div>
            )
          })}
        </div>
        {!S.found && f > 0 && <Note text="Ausgegraute Karten können es nicht mehr sein." />}
        {S.found && (
          <>
            <Callout>
              {f <= mx
                ? <><b>Gefunden in {f} Versuch{f === 1 ? '' : 'en'}.</b> Jeder Versuch schließt etwa die Hälfte der übrigen Karten aus. Wer immer die Mitte nimmt, braucht bei {S.count} Karten nie mehr als {mx}.</>
                : <><b>Gefunden in {f} Versuchen.</b> Tipp: Nimm immer die Mitte des Bereichs, der noch übrig ist. Dann fällt jedes Mal die Hälfte weg, und {mx} Versuche reichen immer.</>}
            </Callout>
            <div><Btn s="outline" small full={false} onClick={() => { S.newSortedGame(); S.engine.emit() }}>Nochmal mit neuen Karten</Btn></div>
          </>
        )}
      </>
    )
  }
  if (step.type === 'explore.doubling') {
    const n = S.dn, lg = Math.round(Math.log2(n + 1)), show = S.lastOpDouble
    const dblRow = (label: string, steps: string, time: string, delta: string | null, lin: boolean) => (
      <div class="box row">
        <div class="grow col" style={{ gap: '2px' }}>
          <span class="muted fs-body">{label}</span>
          <span class="mono tnum fs-title" style={{ fontWeight: 500 }}>{steps}</span>
          <span class="mono muted fs-foot">{time} im schlimmsten Fall</span>
        </div>
        {delta && <span class="delta" style={{ color: lin ? 'var(--bad)' : 'var(--ok)', background: lin ? 'var(--badSoft)' : 'var(--okSoft)' }}>{delta}</span>}
      </div>
    )
    const million = (1 << 20) - 1
    return (
      <>
        {header('Entdecken')}
        <div class="stack8">
          <div class="row base" style={{ gap: '8px' }}>
            <span class="mono muted fs-callout">n =</span>
            <span class="mono tnum fs-lt" style={{ fontWeight: 500 }}>{Fmt.int(n)}</span>
          </div>
          {dblRow('Gemischt durchsuchen', Fmt.int(n), Fmt.time(n), show ? '×2' : null, true)}
          {dblRow('Sortiert halbieren', String(lg), Fmt.time(lg), show ? '+1' : null, false)}
          <div class="btnrow">
            <Btn s="outline" small disabled={n >= 2 ** 30} onClick={() => S.doubleN()}>Verdoppeln</Btn>
            <Btn s="outline" small disabled={n >= million} onClick={() => S.jumpMillion()}>Auf 1 Million</Btn>
          </div>
        </div>
        {S.presses > 0 && (n >= million
          ? (() => {
            const size = n >= 2 ** 30 - 1 ? 'einer Milliarde' : `${Fmt.int(Math.round(n / 1e6))} Million` + (n >= 2_000_000 ? 'en' : '')
            return <Callout>Bei rund {size} Karten: <b>{Fmt.time(n)}</b> gegen <b>{Fmt.time(lg)}.</b> Je größer n, desto weiter liegen die beiden auseinander.</Callout>
          })()
          : <Callout>Gemischt verdoppeln sich die Schritte mit n. Sortiert kommt bei jeder Verdopplung nur ein Schritt dazu.</Callout>)}
        <Note text="Genau genommen wird aus n jeweils 2n + 1, damit beim Halbieren immer eine Mitte da ist." />
      </>
    )
  }
  // name
  return (
    <>
      {header('Benennen')}
      <div class="col">
        <Hairline />
        {(step.items ?? []).map((it, i) => (
          <div key={i}>
            <div class="namecard">
              <div class="sym" style={{ color }}>{it.image ? <DeviceGlyph kind={it.image} accent={color} /> : it.symbol}</div>
              <div class="grow col" style={{ gap: '4px' }}>
                <span class="fs-body semi">{it.name}</span>
                <span class="muted fs-body">{it.desc}</span>
              </div>
            </div>
            <Hairline />
          </div>
        ))}
      </div>
      {step.note && <Callout>{step.note}</Callout>}
    </>
  )
}

// MARK: Ergebnisse

function KPIRow({ items }: { items: { v: string; l: string; ok?: boolean }[] }) {
  return (
    <div class="kpis">
      {items.map((k, i) => <div key={i}><span class="v" style={k.ok ? { color: 'var(--ok)' } : undefined}>{k.v}</span><span class="l">{k.l}</span></div>)}
    </div>
  )
}

function Results({ S }: { S: SessionModel }) {
  const E = useE(), tint = useTint()
  const ids = S.firstOrder
  const okN = ids.filter((id) => S.first[id] === true).length
  const left = E.dueAtoms().length
  const x = E.xpToday, goal = Engine.goal
  const goalHit = S.goalBefore < goal && x >= goal
  const sec = E.C.sections[S.section]
  const next = S.kind === 'lesson' ? E.nextLesson(S.section) : undefined
  const L = next !== undefined ? sec?.lessons[next] : undefined
  return (
    <>
      <div class="stack6">
        <Tag2 text={S.kind === 'lesson' ? 'Lektion abgeschlossen' : 'Wiederholung abgeschlossen'} color={tint(E.colorOfSession(S))} />
        <H2 size={24} t={S.kind === 'lesson'
          ? `${sec?.name ?? ''} · ${Fmt.pad(S.lessonIndex + 1)} ${sec?.lessons[S.lessonIndex]?.t ?? ''}`
          : `${ids.length} Konzept${ids.length === 1 ? '' : 'e'} wiederholt`} />
        <p class="lead">{okN === ids.length ? 'Alles beim ersten Versuch richtig.' : `${okN} von ${ids.length} beim ersten Versuch richtig. Der Rest kommt morgen wieder.`}</p>
      </div>
      <KPIRow items={[
        { v: `${okN}/${ids.length}`, l: 'Korrekt', ok: true },
        { v: `+${S.xp}`, l: 'XP' },
        { v: `${Math.min(x, goal)}/${goal}`, l: goalHit ? 'Tagesziel ✓' : 'Tagesziel', ok: x >= goal },
      ]} />
      <div class="stack10">
        <Week />
        <div class="fs-callout">
          {S.streakResult === 'counted'
            ? <><span class="muted">Streak </span><b class="okc">{E.state.streak} {E.state.streak === 1 ? 'Tag' : 'Tage'}</b><span class="muted"> · heute gezählt</span></>
            : S.streakResult === 'already'
              ? <><span class="muted">Streak </span><b class="okc">{E.state.streak} Tage</b><span class="muted"> · heute schon gezählt</span></>
              : <><span class="muted">Streak </span><b class="warnc">offen</b><span class="muted"> · noch {left} {left > 1 ? 'Wiederholungen' : 'Wiederholung'} fällig, dann zählt der Tag</span></>}
        </div>
      </div>
      {ids.length > 0 && (
        <div class="col">
          <Label2 text="Nächste Abfrage" />
          {ids.map((id) => {
            const ok = S.first[id] === true, m = E.mem[id]
            return (
              <div key={id}>
                <div class="row base" style={{ gap: '10px', padding: '12px 0' }}>
                  <span class="fs-callout semi" style={{ width: '16px', flex: 'none', color: ok ? 'var(--ok)' : 'var(--bad)' }}>{ok ? '✓' : '✗'}</span>
                  <span class="grow fs-body">{E.C.atom(id).title}</span>
                  <span class="muted nowrap fs-foot">in {Fmt.days(S.firstInt[id] ?? 0)} · Stufe {m ? Engine.stage(m) : 1}</span>
                </div>
                <Hairline />
              </div>
            )
          })}
        </div>
      )}
      {L && next !== undefined && <Note text={`Als Nächstes: ${Fmt.pad(next + 1)} · ${L.t ?? ''}`} />}
    </>
  )
}

function PlacementResults({ S }: { S: SessionModel }) {
  const E = useE(), tint = useTint()
  const r = S.placeRes ?? []
  const c = (k: string) => r.filter((x) => x === k).length
  // iOS bezieht sich hier fest auf O-Klassen; die Web-App nimmt den eingestuften Abschnitt
  const sec = E.C.section(S.section)
  const lessons = sec.lessons
  const saved = lessons.reduce((a, l, i) => a + (r[i] === 'known' ? l.min : 0), 0)
  const tip = (b: string, t: string) => (
    <div class="col" style={{ gap: '2px' }}>
      <span class="muted fs-foot semi">{b}</span>
      <span class="fs-body">{t}</span>
    </div>
  )
  return (
    <>
      <div class="stack6">
        <Tag2 text="Einstufung abgeschlossen" color={tint(E.colorOfSession(S))} />
        <H2 size={24} t={`Dein Einstieg in ${sec.name}`} />
      </div>
      <KPIRow items={[{ v: `${c('known')}/${lessons.length}`, l: 'Lektionen bekannt', ok: true }, { v: `${saved} min`, l: 'Lektionszeit gespart' }]} />
      <div class="col">
        <Hairline />
        {lessons.map((l, i) => (
          <div key={i}>
            <div class="row base" style={{ gap: '10px', padding: '12px 0' }}>
              <span class="mono muted fs-foot" style={{ width: '2.4em', flex: 'none' }}>{Fmt.pad(i + 1)}</span>
              <span class="grow fs-body">{l.t ?? ''}</span>
              {r[i] === 'known' ? <span class="okc fs-foot medium">Bekannt</span>
                : r[i] === 'partial' ? <span class="warnc fs-foot medium">Kürzer</span>
                  : <span class="muted fs-foot medium">Neu</span>}
            </div>
            <Hairline />
          </div>
        ))}
      </div>
      <div class="stack12">
        {tip('Bekannt', 'Die Lektion entfällt. Ihre Konzepte steigen auf Stufe 3 ein und kommen in einer Woche als Wiederholung. Sitzen sie dann nicht, fallen sie normal zurück.')}
        {tip('Kürzer', 'Den Teil zum Ausprobieren kannst du überspringen. Die Abfragen bleiben.')}
        {tip('Neu', 'Die ganze Lektion, wie gewohnt.')}
      </div>
    </>
  )
}

