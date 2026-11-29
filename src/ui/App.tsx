import { useEffect, useState } from 'preact/hooks'
import { Engine, type Tab } from '../kernel/engine'
import { DarkCtx, EngineCtx, useSystemDark } from './ctx'
import { Icon } from './bits'
import { TodayView } from './Today'
import { CoursesView } from './Courses'
import { MemoryView } from './Memory'
import { SettingsView } from './Settings'
import { SessionView } from './Session'

export function App({ engine }: { engine: Engine }) {
  const [, setTick] = useState(0)
  const dark = useSystemDark()
  useEffect(() => engine.subscribe(() => setTick((n) => n + 1)), [engine])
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
  return (
    <EngineCtx.Provider value={engine}>
      <DarkCtx.Provider value={dark}>
        <div class="app" aria-hidden={E.session ? 'true' : undefined}>
          {E.tab === 'today' && <TodayView />}
          {E.tab === 'courses' && <CoursesView />}
          {E.tab === 'memory' && <MemoryView />}
          {E.tab === 'settings' && <SettingsView />}
          <nav class="tabbar" aria-label="Bereiche">
            <div class="column">
              {tabs.map((t) => (
                <button key={t.id} type="button" aria-current={E.tab === t.id ? 'page' : undefined}
                  onClick={() => { if (E.tab === t.id && t.id === 'courses') E.setCoursesPath([]); else E.setTab(t.id); window.scrollTo(0, 0) }}>
                  {t.icon()}<span>{t.label}</span>
                </button>
              ))}
            </div>
          </nav>
        </div>
        {E.session && <SessionView key={sessionKey(E)} />}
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
