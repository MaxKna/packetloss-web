import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Engine } from '../kernel/engine'
import { useE } from './ctx'
import { Icon, Wordmark } from './bits'

/** Kopfzeile wie im Prototyp: packet loss▌ · Streak · Tagesziel. Ab 900 px übernimmt die Seitenleiste.
 *  Das Debug-Menü erscheint nur im Demo-Modus. */
export function TopBar({ showDebug = true }: { showDebug?: boolean }) {
  const E = useE()
  return (
    <header class="topbar">
      <div class="column">
        <span class="row" aria-label="Packet Loss" role="img"><Wordmark size={15} /><span class="cursor" /></span>
        <div class="stats">
          <Stats />
          {showDebug && E.prefs.demo && <DebugMenu />}
        </div>
      </div>
    </header>
  )
}

/** Streak und Tagesziel */
export function Stats() {
  const E = useE()
  const st = E.shownStreak, x = E.xpToday, goal = Engine.goal
  return (
    <>
      <span class="row" style={{ gap: '4px', color: st > 0 ? 'var(--warn)' : 'var(--muted)' }} aria-label={`Streak ${st} Tage`}>
        <span style={{ width: '1em', height: '1em', display: 'inline-flex' }}>{Icon.flame()}</span>
        <b style={{ fontWeight: 600, color: st > 0 ? 'var(--warn)' : 'var(--ink)' }}>{st}</b>d
      </span>
      <span class="row nowrap" style={{ gap: '5px' }} aria-label={`Tagesziel: ${x} von ${goal} XP`}>
        <span class="goalbar"><i style={{ width: `${Math.min(1, x / goal) * 100}%` }} /></span>
        <b style={{ fontWeight: 600 }}>{Math.min(x, goal)}</b><span class="muted">/{goal} xp</span>
      </span>
    </>
  )
}

/** Debug-Menü: Tag vorspulen, Zurücksetzen */
export function DebugMenu({ up = false }: { up?: boolean }) {
  const E = useE()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div class="menu-wrap" ref={ref}>
      <button type="button" class="iconbtn" aria-label="Debug" aria-expanded={open} onClick={() => setOpen(!open)}>{Icon.bug()}</button>
      {open && (
        <div class={up ? 'menu up' : 'menu'} role="menu">
          <div class="hd">Debug · Tag {E.day + 1}</div>
          <button type="button" role="menuitem" onClick={() => { E.advanceDay(); setOpen(false) }}>
            <span class="iconbtn">{Icon.forward()}</span>Tag vorspulen
          </button>
          <button type="button" role="menuitem" class="danger" onClick={() => { setOpen(false); confirmReset(E) }}>
            <span class="iconbtn" style={{ color: 'var(--bad)' }}>{Icon.reset()}</span>Zurücksetzen
          </button>
        </div>
      )}
    </div>
  )
}

export function confirmReset(E: Engine) {
  if (window.confirm('Alle Daten zurücksetzen?\n\nFortschritt und Wiederholungen in diesem Browser gehen verloren.')) E.reset()
}

/** Scroll-Container für Tabs */
export function TabPage({ children, class: cls }: { children: ComponentChildren; class?: string }) {
  return (
    <>
      <TopBar />
      <main class={cls ? `column page ${cls}` : 'column page'}>{children}</main>
    </>
  )
}
