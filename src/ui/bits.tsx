// Bausteine aus Theme.swift, SessionView.swift und SettingsView.swift
import type { ComponentChildren, CSSProperties, JSX } from 'preact'
import type { Addon, CodeByLang, LearningPath } from '../kernel/content'
import { brandTint, pathTint, type Tint } from '../kernel/palette'
import { alpha, useE, useK, useTint } from './ctx'

/** Großschreibung am Satzanfang (erster Buchstabe; Zeichen wie „✓ “ davor bleiben). Nomen müssen schon groß stehen. */
export function sentence(s: string): string {
  const i = s.search(/\p{L}/u)
  return i < 0 ? s : s.slice(0, i) + s.charAt(i).toUpperCase() + s.slice(i + 1)
}

export const Hairline = () => <div class="hair" />
/** Abschnittsüberschrift einer Seite: Normalschreibung in Sans, ohne Linie */
export const Label2 = ({ text }: { text: string }) => <h2 class="label2">{sentence(text)}</h2>
/** Kleine Zeile über einem Titel (Umfang, Status) */
export const Eyebrow = ({ text, color }: { text: string; color?: string }) => (
  <div class="eyebrow" style={color ? { color } : undefined}>{sentence(text)}</div>
)
export const Note = ({ text, mono }: { text: string; mono?: boolean }) => <p class={mono ? 'note mono' : 'note'}>{text}</p>
export const Panel = ({ children }: { children: ComponentChildren }) => <div class="panel">{children}</div>
/** Überschrift in Lektionen: unter 20 als Zeilentitel (17), sonst Stufe title (22) */
export const H2 = ({ t, size }: { t: string; size?: number }) => <h2 class={size !== undefined && size < 20 ? 'h2 small' : 'h2'}>{t}</h2>
export const Tag2 = ({ text, color }: { text: string; color: string }) => <div class="tag2" style={{ color }}>{sentence(text)}</div>
export const FbText = ({ t }: { t: string }) => <p class="fb">{t}</p>

export type BtnStyle = 'primary' | 'outline' | 'ok' | 'bad' | { tint: string }

export function Btn(p: {
  children: ComponentChildren; onClick: () => void; s?: BtnStyle; small?: boolean; full?: boolean; disabled?: boolean
  /** Zusatzklasse; `alt` nimmt den Knopf von Enter aus (Zurück, Lösung zeigen) */
  cls?: string
}) {
  const s = p.s ?? 'primary'
  const cls = ['btn', typeof s === 'string' ? (s === 'primary' ? '' : s) : 'tinted', p.small ? 'small' : '', p.full === false ? '' : 'full', p.cls ?? '']
    .filter(Boolean).join(' ')
  const style: CSSProperties | undefined = typeof s === 'object' ? { background: s.tint, borderColor: s.tint } : undefined
  return <button type="button" class={cls} style={style} disabled={p.disabled} onClick={p.onClick}>{p.children}</button>
}

/** Textlink in Akzentfarbe mit voller Tippfläche */
export const MonoLink = ({ text, onClick, color }: { text: string; onClick: () => void; color?: string }) => (
  <button type="button" class="monolink" style={color ? { color } : undefined} onClick={onClick}>{sentence(text)}</button>
)

/** Fortschrittssegmente eines Pfads */
export function Segs({ path }: { path: LearningPath }) {
  const E = useE(), tint = useTint()
  const c = tint(pathTint(path.color))
  return (
    <div class="segs" aria-hidden="true">
      {path.sections.map((id) => {
        const st = E.state.courses[id]
        if (st === undefined && E.C.section(id).soon) return <i key={id} class="soon" />
        return <i key={id} style={{ background: st === 'done' ? c : st === 'active' ? alpha(c, 0.45) : undefined }} />
      })}
    </div>
  )
}

/** R-Balken mit 10 Segmenten */
export function RBar({ r }: { r: number | undefined }) {
  const on = r === undefined ? 0 : Math.round(r * 10)
  const c = r === undefined ? 'var(--line2)' : r >= 0.9 ? 'var(--ok)' : r >= 0.75 ? 'var(--warn)' : 'var(--bad)'
  return (
    <div class="rbar" role="img" aria-label={`Erinnerung ${Math.round((r ?? 0) * 100)} %`}>
      {Array.from({ length: 10 }, (_, i) => <i key={i} style={i < on ? { background: c } : undefined} />)}
    </div>
  )
}

/** Wortmarke „packet loss“: Das „o“ ist das verlorene Bit, ein gestrichelter Ring wie im App-Icon. */
export function Wordmark({ size = 15 }: { size?: number }) {
  // Größen in em, damit die Wortmarke mit der Browser-Schriftgröße wächst (size ist die Größe bei 16 px Grundschrift)
  // Ring so groß wie das „o“ der IBM Plex Mono SemiBold (x-Höhe ≈ 0,52 em). Inline statt Flexbox: Die Unterkante eines
  // eingebetteten SVG liegt im normalen Textfluss verlässlich auf der Grundlinie, vertical-align senkt es um den Überhang.
  // Breite und Höhe inline, damit Regeln wie `.tabbar svg` (Seitenleiste am Desktop) den Ring nicht vergrößern.
  const cell = size * 0.6, ring = size * 0.52, lw = Math.max(1.2, size * 0.09)
  const r = (ring - lw) / 2
  return (
    <span class="mono nowrap" style={{ fontSize: `${size / 16}rem`, fontWeight: 600, color: 'var(--ink)', display: 'inline-block', lineHeight: 1, whiteSpace: 'nowrap' }}>
      packet l
      <svg width={cell} height={ring} viewBox={`0 0 ${cell} ${ring}`} style={{ display: 'inline', width: '0.6em', height: '0.52em', verticalAlign: '-0.01em', overflow: 'visible' }} aria-hidden="true">
        <circle cx={cell / 2} cy={ring / 2} r={r} fill="none" stroke="var(--accent)" stroke-width={lw}
          stroke-dasharray={`${size * 0.1} ${size * 0.06}`} />
      </svg>
      ss
    </span>
  )
}

// MARK: Symbole (statt SF Symbols)

const icon = (d: JSX.Element, label?: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"
    aria-hidden={label ? undefined : 'true'} aria-label={label}>{d}</svg>
)
export const Icon = {
  today: () => icon(<><circle cx="6" cy="5" r="2" /><circle cx="6" cy="19" r="2" /><circle cx="18" cy="9" r="2" /><path d="M6 7v10M18 11c0 4-6 3-11.5 6.5" /></>),
  courses: () => icon(<><path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z" /><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5z" /></>),
  memory: () => icon(<path d="M2 12h3l2-6 3 12 3-15 3 15 2-6h4" />),
  settings: () => icon(<><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>),
  flame: () => icon(<path d="M12 21c-3.9 0-6-2.6-6-5.6 0-3.4 3-5.4 3.5-8.9 2.2 1.4 3.2 3.5 3.2 5.2 1-.6 1.6-1.7 1.8-2.9 2 1.6 3.5 3.8 3.5 6.6 0 3-2.1 5.6-6 5.6z" />),
  bug: () => icon(<><rect x="7" y="7" width="10" height="13" rx="5" /><path d="M9 7a3 3 0 0 1 6 0M12 11v9M7 12H3M21 12h-4M7 16H4M20 16h-3M7.5 9 5 7M16.5 9 19 7" /></>),
  close: () => icon(<path d="M6 6l12 12M18 6 6 18" />),
  chevronRight: () => icon(<path d="M9 5l7 7-7 7" />),
  chevronLeft: () => icon(<path d="M15 5l-7 7 7 7" />),
  forward: () => icon(<path d="M5 6l8 6-8 6zM17 6v12" />),
  reset: () => icon(<><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4h4" /></>),
  puzzle: () => icon(<path d="M10 3a2 2 0 0 1 4 0v2h4v4h-2a2 2 0 0 0 0 4h2v5H5v-5h2a2 2 0 0 0 0-4H5V5h5z" />),
}

// MARK: Inline-Code

/** `code` in Backticks → Mono mit Hintergrund */
export function Inline({ text }: { text: string }) {
  return <>{text.split('`').map((part, i) => (i % 2 === 1 ? <code key={i} class="inl">{part}</code> : part))}</>
}

// MARK: Code

const kws = new Set(['function', 'const', 'let', 'for', 'of', 'while', 'if', 'else', 'return', 'def', 'in', 'range',
  'True', 'False', 'true', 'false', 'func', 'bool', 'boolean', 'int', 'size_t', 'foreach', 'var',
  'für', 'jedes', 'wenn', 'gib', 'zurück'])
const isWordChar = (ch: string) => /[\p{L}\p{N}_]/u.test(ch)

/** Einfache Hervorhebung wie `Highlight.render`: Schlüsselwörter und freistehende Zahlen */
export function highlight(src: string): (string | JSX.Element)[] {
  const out: (string | JSX.Element)[] = []
  let word = '', prev = ' ', before = ' ', plain = ''
  const flushPlain = () => { if (plain) { out.push(plain); plain = '' } }
  const flush = () => {
    if (!word) return
    if (kws.has(word)) { flushPlain(); out.push(<span class="kw">{word}</span>) }
    else if (/^\p{N}+$/u.test(word) && !(/\p{L}/u.test(prev) || prev === '_' || prev === '#')) { flushPlain(); out.push(<span class="num">{word}</span>) }
    else plain += word
    word = ''
  }
  for (const ch of src) {
    if (isWordChar(ch)) {
      if (!word) prev = before
      word += ch
    } else {
      flush(); plain += ch
    }
    before = ch
  }
  flush(); flushPlain()
  return out
}

/** Code-Block mit Sprach-Tabs */
export function CodeBlock({ code }: { code: CodeByLang }) {
  const E = useE()
  const sel = E.state.langs.filter((l) => code[l] !== undefined)
  const list = sel.length === 0 ? [Object.keys(code).sort()[0] ?? ''] : sel
  const act = list.includes(E.state.codeTab) ? E.state.codeTab : list[0]!
  return (
    <div class="stack8">
      {list.length > 1 && (
        <div class="langtabs" role="tablist">
          {list.map((l) => (
            <button key={l} type="button" role="tab" aria-selected={l === act} onClick={() => E.setCodeTab(l)}>{E.C.langName(l)}</button>
          ))}
        </div>
      )}
      <div class="code"><pre>{highlight(code[act] ?? '')}</pre></div>
    </div>
  )
}

export function Callout({ children }: { children: ComponentChildren }) {
  return <div class="callout">{children}</div>
}

export function Foot({ kind, children }: { kind?: 'ok' | 'bad' | 'info'; children: ComponentChildren }) {
  return <div class={`foot ${kind ?? ''}`}><div class="column">{children}</div></div>
}

// MARK: Add-ons

export function addonTint(a: Addon): Tint | undefined { return a.brand ? brandTint(a.brand) : undefined }

/** Kennzeichnet Abschnitte aus einem Add-on mit Herausgeber */
export function AddonBadge({ addon, color }: { addon: Addon; color: string }) {
  return (
    <span class="badge" style={{ color, background: alpha(color, 0.1) }} aria-label={`Add-on ${addon.name} von ${addon.publisher}`}>
      {Icon.puzzle()}{addon.publisher} · {addon.name.toLowerCase()}
    </span>
  )
}

/** Schriftzug des Herausgebers (Logos aus dem Asset-Katalog gibt es im Web nicht) */
export function BrandMark({ addon, size = 18, color }: { addon: Addon; size?: number; color: string }) {
  return (
    <span class={addon.brand?.serif ? 'serif' : 'sans'} style={{ fontSize: `${size / 16}rem`, fontWeight: 600, color }}>
      {addon.brand?.wordmark ?? addon.publisher}
    </span>
  )
}

/** Markenband über Abschnitten eines Add-ons */
export function BrandBanner({ addon }: { addon: Addon }) {
  const tint = useTint(), k = useK()
  const c = addon.brand ? tint(brandTint(addon.brand)) : k.accent
  return (
    <div class="brandbanner" style={{ background: alpha(c, 0.08), ['--brand' as string]: c }}>
      <BrandMark addon={addon} color={c} />
      <span class="muted fs-foot">Add-on · {addon.name}</span>
    </div>
  )
}

/** Streak der letzten sieben Tage */
export function Week() {
  const E = useE()
  const on = new Set(E.state.streakHistory)
  const names = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
  return (
    <div class="week" role="img" aria-label={`Streak: ${E.shownStreak} Tage`}>
      {[-6, -5, -4, -3, -2, -1, 0].map((off) => {
        const d = E.day + off
        const date = new Date(); date.setDate(date.getDate() + off)
        return (
          <div key={off}>
            <i class={(on.has(d) ? 'on' : '') + (off === 0 ? ' today' : '')} />
            <span class={off === 0 ? 'today' : ''}>{names[date.getDay()]}</span>
          </div>
        )
      })}
    </div>
  )
}
