// Tab „Kurse“: Lernpfade → Pfad-Detail → Abschnitt-Detail (CoursesView.swift)
import { useEffect, useState } from 'preact/hooks'
import { Fmt, Sec, type Lesson, type LearningPath, type Section } from '../kernel/content'
import type { NodeState } from '../kernel/engine'
import { pathTint } from '../kernel/palette'
import { alpha, useE, useK, useTint } from './ctx'
import { AddonBadge, BrandBanner, Btn, Eyebrow, Hairline, Icon, Label2, MonoLink, Note, Panel, RBar, Segs, sentence } from './bits'
import { Illo } from './Illo'
import { TabPage } from './Page'

export function CoursesView() {
  const E = useE()
  const r = E.coursesPath[E.coursesPath.length - 1]
  const key = r ? `${r.kind}:${r.id}:${E.coursesPath.length}` : 'list'
  useEffect(() => { window.scrollTo(0, 0) }, [key])
  if (!r) return <PathList />
  if (r.kind === 'path') return <PathDetail key={key} pid={r.id} />
  return <SectionDetail key={key} sid={r.id} />
}

function BackLink({ text }: { text: string }) {
  const E = useE()
  return <button type="button" class="back" onClick={() => E.setCoursesPath(E.coursesPath.slice(0, -1))}>{Icon.chevronLeft()}{text}</button>
}

function PathList() {
  const E = useE()
  return (
    <TabPage class="courses-list">
      <div class="stack6">
        <Eyebrow text={`${E.paths.length} Lernpfade · ${new Set(E.paths.flatMap((p) => p.sections)).size} Abschnitte`} />
        <h1 class="h1">Lernpfade</h1>
        <p class="lead muted">Jeder Pfad ist eine empfohlene Reihenfolge. Jeden Abschnitt kannst du auch einzeln starten.</p>
      </div>
      <div class="tiles">
        {E.paths.map((P) => <PathTile key={P.id} P={P} />)}
      </div>
    </TabPage>
  )
}

/** Lernpfad als Kachel: Illustration in der Pfadfarbe, Name, Umfang, Fortschritt. */
function PathTile({ P }: { P: LearningPath }) {
  const E = useE(), tint = useTint(), k = useK()
  const c = tint(pathTint(P.color))
  const done = P.sections.filter((s) => E.state.courses[s] === 'done').length
  const active = P.sections.find((s) => E.state.courses[s] === 'active')
  const total = P.sections.reduce((a, s) => a + Sec.minutes(E.C.section(s)), 0)
  const home = E.state.path === P.id
  return (
    <button type="button" class="tile" style={home ? { borderColor: alpha(c, 0.45) } : undefined} aria-label={`Lernpfad ${P.name} öffnen`}
      onClick={() => E.setCoursesPath([{ kind: 'path', id: P.id }])}>
      <div class="art" style={{ background: alpha(c, 0.08), borderBottom: `1px solid ${alpha(c, 0.18)}` }}>
        <Illo kind={P.art} color={c} />
        {home && <span class="home" style={{ color: c, background: alpha(k.surface, 0.85) }}>Startseite</span>}
      </div>
      <div class="body">
        <div class="name">{P.name}</div>
        <div class="meta muted">{P.sections.length} Abschnitte · {Fmt.dur(total)}</div>
        <div style={{ paddingTop: '2px' }}><Segs path={P} /></div>
        <div class="meta trunc">
          {active !== undefined ? <span style={{ color: c }}>Weiter: {E.C.section(active).name}</span>
            : done > 0 ? <span class="muted">{done} von {P.sections.length} fertig</span>
              : <span class="muted">Noch nicht begonnen</span>}
        </div>
      </div>
    </button>
  )
}

function PathDetail({ pid }: { pid: string }) {
  const E = useE(), tint = useTint()
  const P = E.path(pid) ?? E.paths[0]!, c = tint(pathTint(P.color))
  const total = P.sections.reduce((a, s) => a + Sec.minutes(E.C.section(s)), 0)
  return (
    <TabPage class="courses-path">
      <BackLink text="Lernpfade" />
      <div class="split">
        <div class="split-side sticky">
          <div class="hero">
            <Illo kind={P.art} color={c} class="ghost" />
            <h1 class="h1 big">{P.name}</h1>
            <p class="lead">{P.desc}</p>
            <div class="muted fs-foot">{P.sections.length} Abschnitte · {Fmt.dur(total)}</div>
            <Segs path={P} />
            {E.state.path === pid
              ? <div class="fs-foot medium" style={{ color: c }}>Auf deiner Startseite</div>
              : <div><Btn s="outline" small full={false} onClick={() => E.setHomePath(pid)}>Auf die Startseite</Btn></div>}
          </div>
        </div>
        <div class="split-main">
          <div class="stack10">
            <Label2 text="Abschnitte" />
            <Note text="Empfohlene Reihenfolge. Jeden Abschnitt kannst du auch einzeln starten." />
            <div class="col">
              {P.sections.map((sid, i) => (
                <div key={sid}>
                  <SectionRow sid={sid} idx={i} P={P} />
                  <Hairline />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </TabPage>
  )
}

function StatusText({ sid }: { sid: string }) {
  const E = useE(), tint = useTint()
  const s = E.C.section(sid), st = E.state.courses[sid]
  const [t, c] = st === 'done' ? ['fertig', 'var(--ok)']
    : st === 'active' ? ['aktiv', tint(E.colorOf(sid))]
      : s.soon ? (E.state.watch.includes(sid) ? ['vorgemerkt', 'var(--warn)'] : ['bald', 'var(--muted)'])
        : ['verfügbar', 'var(--ink)']
  return <span class="secstat" style={{ color: c }}>{sentence(t)}</span>
}

function SectionRow({ sid, idx, P }: { sid: string; idx: number; P: LearningPath }) {
  const E = useE(), tint = useTint()
  const s = E.C.section(sid)
  const others = E.pathsOf(sid).filter((p) => p.id !== P.id)
  const soon = s.soon && E.state.courses[sid] === undefined
  const c = tint(E.colorOf(sid, P))
  const addon = E.C.addonOf(sid)
  return (
    <button type="button" class="secrow" onClick={() => E.setCoursesPath([...E.coursesPath, { kind: 'section', id: sid }])}>
      <span class="num" style={{ color: c }}>§{Fmt.pad(idx + 1)}</span>
      <span class="grow col" style={{ gap: '2px' }}>
        {addon && <AddonBadge addon={addon} color={c} />}
        <span class="name" style={{ color: soon ? 'var(--muted)' : 'var(--ink)' }}>{s.name}</span>
        <span class="sub">{s.sub} · {s.lessons.length} Lektionen{others.length ? ` · auch in ${others.map((o) => o.short).join(', ')}` : ''}</span>
      </span>
      <StatusText sid={sid} />
    </button>
  )
}

/** undefined = Standard (aktuelle Lektion), null = alle zu, Zahl = offen */
type OpenRow = number | null | undefined

function SectionDetail({ sid }: { sid: string }) {
  const E = useE(), tint = useTint()
  const [openRow, setOpenRow] = useState<OpenRow>(undefined)
  const s = E.C.section(sid), st = E.state.courses[sid]
  const first = E.coursesPath[0]
  const fromPath = first?.kind === 'path' ? E.path(first.id) : undefined
  const P = fromPath && fromPath.sections.includes(sid) ? fromPath : E.homePathFor(sid)
  const c = tint(E.colorOf(sid, P))
  const others = E.pathsOf(sid).filter((p) => p.id !== P.id)
  const addon = E.C.addonOf(sid)
  return (
    <TabPage class="courses-section">
      <BackLink text={P.name} />
      {addon?.brand && <BrandBanner addon={addon} />}
      <div class="hero">
        <Illo kind={s.art} color={c} class="ghost" />
        <Eyebrow text={`§${Fmt.pad(P.sections.indexOf(sid) + 1)} · ${s.level} · ${s.lessons.length} Lektionen · ${Fmt.dur(Sec.minutes(s))}`} />
        {addon && !addon.brand && <AddonBadge addon={addon} color={c} />}
        <h1 class="h1 big">{s.name}</h1>
        <p class="lead">{s.desc}</p>
        {others.length > 0 && <div class="muted fs-foot">Auch im Pfad {others.map((o) => o.name).join(', ')}</div>}
      </div>
      <div class="split">
        <div class="split-side sticky">
          <Panel><StartPanel sid={sid} s={s} st={st} c={c} /></Panel>
          {s.learn && (
            <div class="stack10">
              <Label2 text="Lernziele" />
              <div class="stack8">
                {s.learn.map((x) => (
                  <div key={x} class="row base" style={{ gap: '6px' }}>
                    <span class="mono fs-callout" style={{ color: c, width: '18px', flex: 'none' }}>→</span>
                    <span class="fs-body">{x}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div class="stack10">
            <Label2 text="Voraussetzungen" />
            {s.prereq.length === 0 ? <Note text="Keine. Du kannst direkt einsteigen." /> : (
              <>
                <div class="wrap">
                  {s.prereq.map((pid) => {
                    const met = E.state.courses[pid] !== undefined
                    return (
                      <button key={pid} type="button" class="chip" style={met ? { color: 'var(--ok)', borderColor: 'color-mix(in srgb, var(--ok) 40%, transparent)' } : undefined}
                        onClick={() => E.setCoursesPath([...E.coursesPath, { kind: 'section', id: pid }])}>
                        {(met ? '✓ ' : '') + E.C.section(pid).name}
                      </button>
                    )
                  })}
                </div>
                <Note text="Empfohlen, aber keine Pflicht." />
              </>
            )}
          </div>
        </div>
        <div class="split-main">
          <div class="stack10">
            <Label2 text="Lektionen" />
            {Sec.allReal(s) ? <LessonRail sid={sid} color={c} openRow={openRow} setOpenRow={setOpenRow} />
              : <Note text={`${s.lessons.length} Lektionen werden gerade erstellt.`} />}
            {sid === 'bigo' && <Note text="Im Prototyp ist nur Lektion 01 spielbar." />}
          </div>
        </div>
      </div>
    </TabPage>
  )
}

function StartPanel({ sid, s, st, c }: { sid: string; s: Section; st: string | undefined; c: string }) {
  const E = useE()
  if (s.soon && st === undefined) {
    const w = E.state.watch.includes(sid)
    return (
      <>
        <p class="lead" style={{ color: 'var(--ink)' }}>Dieser Abschnitt ist in Arbeit. Merk ihn dir vor, dann siehst du ihn, sobald er fertig ist.</p>
        <div><Btn s="outline" small full={false} onClick={() => E.toggleWatch(sid)}>{w ? '✓ Vorgemerkt' : 'Vormerken'}</Btn></div>
      </>
    )
  }
  if (st === 'done') {
    const due = E.C.atomsOf(sid).filter((a) => E.isDue(a)).length
    return (
      <>
        <Eyebrow text="Fertig" color="var(--ok)" />
        <p class="lead" style={{ color: 'var(--ink)' }}>Die Konzepte sind in der Wiederholung{due > 0 ? `, ${due} davon heute fällig.` : ' und gerade nicht fällig.'}</p>
        <RBar r={E.topicR(sid)} />
        {due > 0 && <div><Btn small full={false} onClick={() => E.startSession('review', { topic: sid })}>Diesen Abschnitt wiederholen</Btn></div>}
      </>
    )
  }
  if (st === 'active') {
    const next = E.nextLesson(sid)
    const playable = next !== undefined && Sec.isPlayable(s, next)
    const hasPlacement = E.C.placement[sid] !== undefined
    const f = Sec.firstPlayable(s)
    return (
      <>
        <Eyebrow text="Aktiv" color={c} />
        <p class="lead" style={{ color: 'var(--ink)' }}>
          {next !== undefined
            ? `Nächste Lektion: ${Fmt.pad(next + 1)} · ${s.lessons[next]?.t ?? ''}` + (playable ? '' : '. Noch nicht spielbar.')
            : 'Alle Lektionen erledigt. Die Konzepte sind in der Wiederholung.'}
        </p>
        {next !== undefined && playable
          ? (
            <>
              <div><Btn s={{ tint: c }} small full={false} onClick={() => E.requestLesson(sid, next)}>Lektion {Fmt.pad(next + 1)} starten →</Btn></div>
              {E.budgetHint(sid, next) && <div class="muted fs-foot">Tagesbudget erreicht: heute {E.newToday} von {E.prefs.budget} neu</div>}
            </>
          )
          : f !== undefined
            ? <div><Btn s="outline" small full={false} onClick={() => E.requestLesson(sid, f)}>Lektion {Fmt.pad(f + 1)} nochmal üben →</Btn></div>
            : null}
        {hasPlacement && (E.state.place
          ? (
            <div class="row wrap muted fs-foot" style={{ gap: '4px 8px' }}>
              Einstufung: {E.placeCount('known')} bekannt · {E.placeCount('partial')} kürzer · {E.placeCount('new')} neu ·
              <MonoLink text="neu einstufen" onClick={() => E.startSession('placement', { topic: sid })} />
            </div>
          ) : (
            <div class="row wrap muted fs-foot" style={{ gap: '4px 8px' }}>
              Vorwissen?
              <MonoLink text="einstufung nachholen" onClick={() => E.startSession('placement', { topic: sid })} />
            </div>
          ))}
      </>
    )
  }
  const f = Sec.firstPlayable(s)
  if (f !== undefined) {
    const pl = E.C.placement[sid]
    return (
      <>
        {pl && (
          <div class="stack6">
            <Btn s={{ tint: c }} onClick={() => E.startSection('placement', sid)}>Mit Einstufung starten</Btn>
            <Note text={`${pl.length} Fragen, ca. 3 min. Für alle mit Vorwissen. Was du schon kannst, überspringst du.`} />
          </div>
        )}
        <div class="stack6">
          <Btn s={pl ? 'outline' : { tint: c }} onClick={() => E.requestLesson(sid)}>Von vorn beginnen</Btn>
          <Note text={`Startet direkt mit Lektion ${Fmt.pad(f + 1)}. Ohne Vorwissen der beste Weg.`} />
        </div>
      </>
    )
  }
  return (
    <>
      <Eyebrow text="Verfügbar" />
      <p class="lead" style={{ color: 'var(--ink)' }}>Für diesen Abschnitt gibt es noch keine spielbaren Lektionen.</p>
    </>
  )
}

/** Lektionen als Schiene mit Punkten (wie ein Commit-Graph). */
function LessonRail({ sid, color, openRow, setOpenRow }: { sid: string; color: string; openRow: OpenRow; setOpenRow: (r: OpenRow) => void }) {
  const E = useE()
  const s = E.C.section(sid), states = E.nodeStates(sid)
  const curIdx = states.indexOf('current')
  const cur = openRow !== undefined ? openRow : curIdx >= 0 ? curIdx : null
  const n = s.lessons.length
  return (
    <div class="rail">
      {s.lessons.map((L, i) => {
        const ns = states[i]!, open = cur === i
        return (
          <div key={i} class="item">
            <div class="gut">
              <div class="line" style={{ top: i === 0 ? '18px' : '0', bottom: i === n - 1 ? 'auto' : '0', height: i === n - 1 ? (i === 0 ? '0' : '18px') : undefined }} />
              <RailDot state={ns} color={color} />
            </div>
            <div class="grow col">
              <button type="button" class="head" aria-expanded={open} onClick={() => setOpenRow(open ? null : i)}>
                <span class="mono fs-foot" style={{ color: ns === 'current' ? color : 'var(--muted)' }}>{Fmt.pad(i + 1)}</span>
                <span class="grow t" style={{ fontWeight: ns === 'current' ? 600 : 500, color: ns === 'locked' ? 'var(--muted)' : 'var(--ink)' }}>{L.t ?? 'In Arbeit'}</span>
                <span class="mono muted nowrap fs-foot">{L.min} min</span>
              </button>
              {open && <div class="detail"><LessonDetail sid={sid} i={i} ns={ns} L={L} color={color} /></div>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function LessonDetail({ sid, i, ns, L, color }: { sid: string; i: number; ns: NodeState; L: Lesson; color: string }) {
  const E = useE()
  const status = (t: string) => <div class="muted fs-foot">{t}</div>
  let body
  if (Sec.isPlayable(E.C.section(sid), i) && ns !== 'locked') {
    const known = E.placeResult(sid, i) === 'known', learned = E.lessonLearned(sid, i)
    body = (
      <>
        {status(known ? 'Laut Einstufung bekannt' : learned ? 'Erledigt'
          : E.budgetHint(sid, i) ? 'Bereit · Tagesbudget erreicht' : 'Bereit')}
        <div class="row wrap" style={{ gap: '14px' }}>
          <Btn s={{ tint: color }} small full={false} onClick={() => E.requestLesson(sid, i)}>
            {(known ? 'Trotzdem ansehen' : learned ? 'Nochmal üben' : 'Starten') + ' →'}
          </Btn>
          {E.C.placement[sid] !== undefined && E.state.place === undefined && !learned &&
            <MonoLink text="erst einstufen · 3 min" onClick={() => E.startSection('placement', sid)} />}
        </div>
      </>
    )
  } else {
    body = status(ns === 'done' ? 'Erledigt · Konzepte in der Wiederholung'
      : ns === 'known' ? 'Laut Einstufung bekannt · direkt in der Wiederholung'
        : ns === 'current' ? 'Als Nächstes · noch nicht gebaut'
          : `Gesperrt · wird frei nach ${Fmt.pad(i)}`)
  }
  return (
    <>
      {L.k && <div class="ink2 fs-body">{L.k}</div>}
      {body}
    </>
  )
}

function RailDot({ state, color }: { state: NodeState; color: string }) {
  const k = useK()
  return (
    <svg class="dot" viewBox="-5.5 -5.5 11 11" style={{ overflow: 'visible' }} aria-hidden="true">
      {state === 'done' && <circle r={5.5} fill={color} />}
      {state === 'current' && <><circle r={9.5} fill={alpha(color, 0.22)} /><circle r={5.5} fill={color} /></>}
      {state === 'known' && <circle r={4.75} fill={k.bg} stroke={color} stroke-width={1.5} stroke-dasharray="2 2" />}
      {state === 'locked' && <circle r={4.75} fill={k.bg} stroke={k.line2} stroke-width={1.5} />}
    </svg>
  )
}
