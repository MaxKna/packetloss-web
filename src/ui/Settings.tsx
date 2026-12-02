// Tab „Einstellungen“ (SettingsView.swift). Statt Inhalts-Updates: Sicherung als Datei.
import { useRef, useState } from 'preact/hooks'
import { Engine } from '../kernel/engine'
import { Fmt } from '../kernel/content'
import { brandTint, pathTint } from '../kernel/palette'
import { BackupError, budgetChoices, parseBackup } from '../kernel/store'
import { appVersion } from '../kernel/version'
import { showcaseItems } from '../kernel/session'
import { useE, useTint } from './ctx'
import { BrandMark, Btn, CodeBlock, Eyebrow, Inline, Label2, Note } from './bits'
import { TabPage, confirmReset } from './Page'

export function SettingsView() {
  const E = useE()
  const [langWarn, setLangWarn] = useState(false)
  const tips = E.state.langs.filter((l) => E.C.tips[l] !== undefined)
  const sample = E.C.sample
  return (
    <TabPage class="settings">
      <div class="stack6">
        <Eyebrow text={`${Fmt.int(E.state.xp)} XP gesamt · Tagesziel ${Engine.goal} XP`} />
        <h1 class="h1">Einstellungen</h1>
      </div>
      <div class="cols2">
        <LearnSection />
        {E.C.langs.length > 0 && (
          <div class="stack10">
            <Label2 text="Programmiersprachen" />
            <Note text="Code erscheint in den Sprachen, die du auswählst. Bei mehreren schaltest du in jeder Aufgabe um. Die Konzepte sind überall gleich. Lektion 01 bis 03 von O-Klassen kommen ohne Code aus." />
            <div class="wrap">
              {E.C.langs.map((l) => (
                <button key={l.id} type="button" class="pill" aria-pressed={E.state.langs.includes(l.id)}
                  onClick={() => setLangWarn(!E.toggleLang(l.id))}>{l.name}</button>
              ))}
            </div>
            {langWarn && <p class="badc fs-callout" style={{ margin: 0 }}>Mindestens eine Sprache muss ausgewählt bleiben.</p>}
          </div>
        )}
        {Object.keys(sample).length > 0 && (
          <div class="stack10">
            <Label2 text="Vorschau" />
            <Note text="Gibt es in der Liste ein Element doppelt? Zwei Schleifen ineinander vergleichen jedes Paar: O(n²)." />
            <CodeBlock code={sample} />
          </div>
        )}
        {tips.length > 0 && (
          <div class="stack10">
            <Label2 text="Sprachspezifisch" />
            <div class="stack12">
              {tips.map((l) => (
                <div key={l} class="col" style={{ gap: '2px' }}>
                  <span class="muted fs-foot semi">{E.C.langName(l)}</span>
                  <span class="fs-body"><Inline text={E.C.tips[l] ?? ''} /></span>
                </div>
              ))}
            </div>
          </div>
        )}
        <AddonSection />
        <ContentSection />
        <BackupSection />
        <div class="stack10">
          <Label2 text="Debug" />
          <div class="row" style={{ gap: '10px' }}>
            <Btn s="outline" small full={false} onClick={() => E.advanceDay()}>Tag vorspulen</Btn>
            <Btn s="outline" small full={false} onClick={() => confirmReset(E)}>Zurücksetzen</Btn>
          </div>
          <Note text={`Simulierter Tag ${E.day + 1}. Vorspulen lässt Wiederholungen fällig werden.`} />
        </div>
      </div>
    </TabPage>
  )
}

/** Lernen: Tagesbudget für neue Konzepte und Demo-Modus (pro Gerät) */
function LearnSection() {
  const E = useE()
  const { budget, demo } = E.prefs
  return (
    <div class="stack10">
      <Label2 text="Lernen" />
      <div class="stack8">
        <span class="fs-body semi">Neue Konzepte pro Tag</span>
        <div class="wrap" role="group" aria-label="Tagesbudget für neue Konzepte">
          {budgetChoices.map((n) => (
            <button key={n} type="button" class="pill" aria-pressed={budget === n} disabled={demo} onClick={() => E.setBudget(n)}>{n}</button>
          ))}
        </div>
        <Note text={demo
          ? 'Im Demo-Modus gibt es kein Tagesbudget.'
          : `Neu heute: ${E.newToday} von ${budget}. Darüber fragt die App vor einer neuen Lektion nach, sperrt aber nichts. Wiederholungen zählen nicht.`} />
      </div>
      <label class="card row" style={{ gap: '12px', cursor: 'pointer' }}>
        <div class="grow col" style={{ gap: '2px' }}>
          <span class="fs-body semi">Demo-Modus</span>
          <span class="ink2 fs-callout">Unbegrenzt neue Lektionen, zum Ausprobieren und Vorführen.</span>
        </div>
        <button type="button" role="switch" class="toggle" aria-checked={demo} aria-label="Demo-Modus"
          style={demo ? { background: 'var(--accent)' } : undefined} onClick={() => E.setDemo(!demo)} />
      </label>
      {demo && <ShowcaseList />}
      <Note text="Beide Einstellungen gelten nur für diesen Browser." />
    </div>
  )
}

/** Demo-Modus: jeden Schritttyp mit einem echten Beispiel ansehen, ohne Bewertung */
function ShowcaseList() {
  const E = useE()
  const items = showcaseItems(E.C).map((x) => x.item)
  if (items.length === 0) return null
  return (
    <div class="stack8">
      <span class="fs-body semi">Schritttypen ansehen</span>
      <div class="wrap" role="group" aria-label="Schritttypen ansehen">
        <button type="button" class="pill" onClick={() => E.startShowcase()}>Alle nacheinander</button>
        {items.map((it) => (
          <button key={it.type} type="button" class="pill" onClick={() => E.startShowcase(it.type)}>{it.label}</button>
        ))}
      </div>
      <Note text="Je ein Beispiel aus den Lektionen. Antworten zählen nicht für den Lernstand." />
    </div>
  )
}

/** Add-ons: Branchen- oder Firmenwissen, das bestehende Lernpfade ergänzt */
function AddonSection() {
  const E = useE(), tint = useTint()
  if (E.C.addons.length === 0) return null
  return (
    <div class="stack10">
      <Label2 text="Add-ons" />
      <Note text="Add-ons ergänzen Lernpfade um Abschnitte mit Branchen- oder Firmenwissen. Sie erscheinen im Pfad an passender Stelle." />
      {E.C.addons.map((a) => {
        const on = E.enabledAddons.has(a.id)
        const c = tint(a.brand ? brandTint(a.brand) : pathTint(E.C.path(a.path)?.color ?? 'algo'))
        return (
          <label key={a.id} class="card row" style={{ gap: '12px', cursor: 'pointer' }}>
            <div class="grow col" style={{ gap: '2px' }}>
              {a.brand && <BrandMark addon={a} size={14} color={c} />}
              <span class="fs-body semi">{a.name}</span>
              <span class="muted fs-foot">{a.publisher} · ergänzt {E.C.path(a.path)?.name ?? a.path} · {a.sections.length} Abschnitte</span>
              <span class="ink2 fs-callout">{a.desc}</span>
            </div>
            <button type="button" role="switch" class="toggle" aria-checked={on} aria-label={a.name}
              style={on ? { background: c } : undefined} onClick={() => E.setAddon(a.id, !on)} />
          </label>
        )
      })}
    </div>
  )
}

/** Inhalte: Version und Quellen */
function ContentSection() {
  const E = useE(), C = E.C
  const rejected = Object.entries(C.rejected).sort(([a], [b]) => (a < b ? -1 : 1))
  return (
    <div class="stack10">
      <Label2 text="Inhalte" />
      <div class="muted fs-foot">Web-App {appVersion}</div>
      {C.sources.map((s) => (
        <div key={s.id} class="muted fs-foot">
          {s.isSample ? 'Beispielinhalt' : s.id} v{s.version} · mit der Web-App ausgeliefert · {s.packs} {s.packs === 1 ? 'Paket' : 'Pakete'}
        </div>
      ))}
      {rejected.map(([id, reason]) => (
        <div key={id} class="badc fs-foot">{id} nicht geladen: {reason}</div>
      ))}
      <Note text="Neue Inhalte kommen mit dem nächsten Deploy. Neu laden holt sie ab." />
    </div>
  )
}

/** Sicherung: Lernstand als JSON-Datei exportieren und wieder einlesen */
function BackupSection() {
  const E = useE()
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const exportFile = () => {
    const b = E.backup(appVersion)
    const blob = new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const d = new Date(), p = (n: number) => String(n).padStart(2, '0')
    a.href = url
    a.download = `packetloss-sicherung-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setMsg({ ok: true, text: `${E.events.length} Ereignisse exportiert.` })
  }
  const importFile = async (f: File) => {
    try {
      const b = parseBackup(await f.text())
      if (!window.confirm(`Sicherung mit ${b.events.length} Ereignissen einlesen?\n\nDer aktuelle Lernstand in diesem Browser wird ersetzt.`)) return
      E.restore(b)
      setMsg({ ok: true, text: `Sicherung eingelesen: ${b.events.length} Ereignisse.` })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof BackupError ? e.message : 'Die Datei konnte nicht gelesen werden.' })
    }
  }
  return (
    <div class="stack10">
      <Label2 text="Sicherung" />
      <Note text="Der Lernstand liegt nur in diesem Browser. Exportiere ihn als Datei, um ihn zu sichern oder auf ein anderes Gerät mitzunehmen." />
      <div class="row" style={{ gap: '10px' }}>
        <Btn s="outline" small full={false} onClick={exportFile}>Exportieren</Btn>
        <Btn s="outline" small full={false} onClick={() => file.current?.click()}>Importieren</Btn>
        <input ref={file} type="file" accept="application/json,.json"
          onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) void importFile(f); (e.currentTarget as HTMLInputElement).value = '' }} />
      </div>
      {msg && <p class={msg.ok ? 'note' : 'note badc'} style={msg.ok ? undefined : { color: 'var(--bad)' }}>{msg.text}</p>}
    </div>
  )
}
