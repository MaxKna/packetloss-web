import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Engine, type Tab } from '../kernel/engine'
import { DarkCtx, EngineCtx, useSystemDark } from './ctx'
import { Icon, Wordmark } from './bits'
import { DebugMenu, Stats } from './Page'
import { appVersion } from '../kernel/version'
import { applyInitialLocation, startRouter } from './router'
import { TodayView } from './Today'
import { CoursesView } from './Courses'
import { MemoryView } from './Memory'
import { SettingsView } from './Settings'
import { SessionView } from './Session'
import { BudgetHintView } from './Hint'

export function App({ engine }: { engine: Engine }) {
  const [, setTick] = useState(0)
  const dark = useSystemDark()
  // Deep Link vor dem ersten Rendern übernehmen
  useState(() => applyInitialLocation(engine))
  useEffect(() => engine.subscribe(() => setTick((n) => n + 1)), [engine])
  useEffect(() => startRouter(engine), [engine])
  // Wie scenePhase .active in iOS: beim Zurückkehren Uhr und Lernstand auffrischen
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') engine.activate() }
    // Änderungen aus einem anderen Tab übernehmen
    const onStorage = (e: StorageEvent) => { if (e.key?.startsWith('packetloss.')) { engine.reload(); engine.emit() } }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('storage', onStorage)
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('storage', onStorage) }
  }, [engine])

  const tabs: { id: Tab; label: string; icon: () => preact.JSX.Element }[] = [
    { id: 'today', label: 'Heute', icon: Icon.today },
    { id: 'courses', label: 'Kurse', icon: Icon.courses },
    { id: 'memory', label: 'Gedächtnis', icon: Icon.memory },
    { id: 'settings', label: 'Einstellungen', icon: Icon.settings },
  ]
  const E = engine
  // Tabbar am Handy: nur Symbole, sobald eine Beschriftung nicht mehr in eine Zeile passt (wie Android)
  const nav = useRef<HTMLElement>(null)
  const [iconsOnly, setIconsOnly] = useState(false)
  useLayoutEffect(() => {
    const el = nav.current
    if (!el) return
    const check = () => {
      if (typeof matchMedia === 'function' && matchMedia('(min-width: 900px)').matches) { setIconsOnly(false); return }
      const btns = [...el.querySelectorAll<HTMLElement>('.column > button')]
      if (btns.length === 0 || btns[0]!.clientWidth === 0) return
      // scrollWidth ist die natürliche Breite der Beschriftung, auch wenn sie gerade versteckt ist
      setIconsOnly(!btns.every((b) => (b.querySelector<HTMLElement>('.tl')?.scrollWidth ?? 0) <= b.clientWidth - 4))
    }
    check()
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(check) : null
    ro?.observe(el)
    window.addEventListener('resize', check)
    return () => { ro?.disconnect(); window.removeEventListener('resize', check) }
  }, [])
  return (
    <EngineCtx.Provider value={engine}>
      <DarkCtx.Provider value={dark}>
        <div class={iconsOnly ? 'app tabicons' : 'app'} aria-hidden={E.session || E.hint ? 'true' : undefined}>
          {/* Handy: Tabbar unten. Ab 900 px: feste Seitenleiste mit Wortmarke und Tagesstand. */}
          <nav class="tabbar" aria-label="Bereiche" ref={nav}>
            <div class="side-head desk"><span class="row" aria-label="Packet Loss" role="img"><Wordmark size={17} /><span class="cursor" /></span></div>
            <div class="column">
              {tabs.map((t) => (
                <button key={t.id} type="button" aria-current={E.tab === t.id ? 'page' : undefined}
                  aria-label={iconsOnly ? t.label : undefined} title={iconsOnly ? t.label : undefined}
                  onClick={() => { if (E.tab === t.id && t.id === 'courses') E.setCoursesPath([]); else E.setTab(t.id); window.scrollTo(0, 0) }}>
                  {t.icon()}<span class="tl">{t.label}</span>
                </button>
              ))}
            </div>
            <div class="side-foot desk">
              <div class="row side-stats"><Stats /></div>
              <div class="row">
                <span class="muted grow fs-foot" style={{ fontFamily: 'var(--sans)' }}>{E.prefs.demo ? `Tag ${E.day + 1} · ` : ''}Web {appVersion}</span>
                {E.prefs.demo && <DebugMenu up />}
              </div>
            </div>
          </nav>
          <div class="main">
            {E.tab === 'today' && <TodayView />}
            {E.tab === 'courses' && <CoursesView />}
            {E.tab === 'memory' && <MemoryView />}
            {E.tab === 'settings' && <SettingsView />}
          </div>
        </div>
        {E.session && <SessionView key={sessionKey(E)} />}
        {E.hint && !E.session && <BudgetHintView />}
      </DarkCtx.Provider>
    </EngineCtx.Provider>
  )
}

const keys = new WeakMap<object, number>()
let nextKey = 1
function sessionKey(E: Engine): number {
  const s = E.session!
  if (!keys.has(s)) keys.set(s, nextKey++)
  return keys.get(s)!
}
