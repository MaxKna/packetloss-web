// Navigation im Browser-Verlauf: Tab, Kurs-Pfad und laufende Session stehen im Hash,
// damit „Zurück“ innerhalb der App navigiert. Beispiele:
//   #/heute
//   #/kurse/pfad/algo/abschnitt/bigo
//   #/kurse/pfad/algo/abschnitt/bigo/session
// Hash statt Pfad, weil die App relativ (base './') unter jedem Pfad laufen soll.
import type { Engine, Route, Tab } from '../kernel/engine'

const slugs: Record<Tab, string> = { today: 'heute', courses: 'kurse', memory: 'gedaechtnis', settings: 'einstellungen' }
const tabOf = Object.fromEntries(Object.entries(slugs).map(([t, s]) => [s, t as Tab])) as Record<string, Tab>

export interface Loc { tab: Tab; path: Route[]; session: boolean }

/** Hash für den aktuellen Stand der Engine */
export function hashOf(E: Engine): string {
  let h = `#/${slugs[E.tab]}`
  if (E.tab === 'courses') for (const r of E.coursesPath) h += `/${r.kind === 'path' ? 'pfad' : 'abschnitt'}/${encodeURIComponent(r.id)}`
  if (E.session) h += '/session'
  return h
}

/** Liest einen Hash. Unbekannte Tabs ergeben null, unbekannte Pfade und Abschnitte werden abgeschnitten. */
export function parseHash(hash: string, E: Engine): Loc | null {
  const parts = hash.replace(/^#\/?/, '').split('/').filter((x) => x !== '')
  const session = parts[parts.length - 1] === 'session'
  if (session) parts.pop()
  const tab = tabOf[parts[0] ?? '']
  if (!tab) return null
  const path: Route[] = []
  if (tab === 'courses') {
    for (let i = 1; i + 1 < parts.length; i += 2) {
      let id: string
      try { id = decodeURIComponent(parts[i + 1]!) } catch { break }
      if (parts[i] === 'pfad' && E.path(id)) path.push({ kind: 'path', id })
      else if (parts[i] === 'abschnitt' && E.C.sections[id]) path.push({ kind: 'section', id })
      else break
    }
  }
  return { tab, path, session }
}

/** Rückfrage vor dem Verlassen einer laufenden Session. Am Ende der Session ohne Rückfrage. */
export function confirmLeave(E: Engine): boolean {
  const S = E.session
  if (!S || S.atEnd || S.kind === 'showcase') return true   // Rundgang: nichts geht verloren
  return window.confirm('Session verlassen?\n\nBereits beantwortete Abfragen bleiben gewertet, der Rest dieser Session entfällt.')
}

/** Session über die Oberfläche verlassen (Schließen-Knopf, Escape) */
export function leaveSession(E: Engine) {
  if (confirmLeave(E)) E.endSession()
}

type Entry = { pl: 'nav' | 'session' }

/** Übernimmt den Hash beim Start (Deep Link). Eine Session lässt sich nicht wiederherstellen. */
export function applyInitialLocation(E: Engine) {
  const r = parseHash(location.hash, E)
  if (r) { E.tab = r.tab; E.coursesPath = r.path }
  history.replaceState({ pl: 'nav' } satisfies Entry, '', hashOf(E))
}

/**
 * Hält Engine und Verlauf synchron: Navigation legt Einträge an, eine Session bekommt einen eigenen Eintrag.
 * Endet die Session über die Oberfläche, wird dieser Eintrag mit history.back() wieder entfernt.
 * Gibt eine Aufräumfunktion zurück.
 */
export function startRouter(E: Engine): () => void {
  let popping = false
  const entry = (): Entry => ({ pl: E.session ? 'session' : 'nav' })
  const sync = () => {
    if (popping) return
    const want = hashOf(E)
    if (want === location.hash) return
    const st = history.state as Entry | null
    if (st?.pl === 'session' && !E.session) { popping = true; history.back(); return }
    if (st?.pl === 'session') history.replaceState(entry(), '', want)
    else history.pushState(entry(), '', want)
  }
  const onPop = () => {
    if (popping) {
      // Session-Eintrag entfernt; hat sich derweil etwas geändert (Tab, Zurücksetzen), neu eintragen
      popping = false
      if (hashOf(E) !== location.hash) history.pushState(entry(), '', hashOf(E))
      return
    }
    const r = parseHash(location.hash, E) ?? { tab: 'today' as Tab, path: [], session: false }
    if (E.session && !r.session) {
      if (!confirmLeave(E)) { history.pushState({ pl: 'session' } satisfies Entry, '', hashOf(E)); return }
      E.session = null
    }
    E.tab = r.tab
    E.coursesPath = r.path
    E.hint = null
    if (r.session && !E.session) {
      // Vorwärts in eine beendete Session: wieder einen Schritt zurück, sonst stünde der Stand doppelt im Verlauf
      popping = true
      history.back()
    } else if (location.hash !== hashOf(E)) {
      // abgeschnittener oder unbekannter Hash
      history.replaceState(entry(), '', hashOf(E))
    }
    E.emit()
    window.scrollTo(0, 0)
  }
  const unsub = E.subscribe(sync)
  window.addEventListener('popstate', onPop)
  return () => { unsub(); window.removeEventListener('popstate', onPop) }
}
