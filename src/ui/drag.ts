// Ziehen und Ablegen für Erkunden-Schritte (ab 0.8.1): ein gemeinsamer Helfer auf Pointer-Events für Maus, Finger und Stift.
// Tippen, Tastatur und Screenreader bleiben unverändert; Ziehen kommt nur dazu. Das Ergebnis des Ablegens
// entscheidet das Modell (SessionModel), hier gibt es keine eigenen Regeln.
import { useEffect, useRef, useState } from 'preact/hooks'

/** Ab dieser Bewegung (px) wird aus Tippen Ziehen; darunter bleibt es ein Tippen */
export const DRAG_START_PX = 8

let scopes = 0

type Active = { id: string; el: HTMLElement; pid: number; x0: number; y0: number; on: boolean; stop: () => void }

export interface Drag {
  /** gezogenes Element (Quell-ID) oder null */
  drag: string | null
  /** Ziel unter dem Zeiger, nur wenn es die gezogene Quelle annimmt */
  over: string | null
  /** Props für ein ziehbares Element; gesperrte (`enabled` false) bekommen keine */
  src(id: string, enabled: boolean): Record<string, unknown>
  /** Klassen für ein ziehbares Element: `dnd` (kein Scrollen/Markieren beim Ziehen), `lifted` während es gezogen wird */
  srcClass(id: string, enabled: boolean): string
  /** Props für ein Ablageziel */
  tgt(key: string): Record<string, string>
  /** Klassen für ein Ablageziel: `dropok` mögliches Ziel, `dropover` Ziel unter dem Zeiger */
  tgtClass(key: string): string
}

/** Ziel unter dem Punkt: das erste Ablageziel des Bereichs, dessen Rechteck den Punkt enthält (ohne die Quelle selbst) */
export function hitTarget(scope: string, x: number, y: number, source: HTMLElement): string | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-dnd="${scope}"]`)) {
    if (el === source || source.contains(el)) continue
    const r = el.getBoundingClientRect()
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return el.dataset.drop ?? null
  }
  return null
}

/**
 * Ziehen ab {@link DRAG_START_PX} Bewegung, sofort (ohne Halten). Ziehbare Elemente haben `touch-action: none`,
 * senkrechtes Wischen außerhalb davon scrollt wie gewohnt. Loslassen außerhalb eines Ziels, Esc oder ein
 * abgebrochener Zeiger legen nichts ab. `accepts` sagt, welche Ziele eine Quelle annehmen (Hervorhebung, Ablage).
 */
export function useDrag(onDrop: (id: string, target: string) => void, accepts: (id: string, target: string) => boolean = () => true): Drag {
  const scope = useRef(`d${++scopes}`).current
  const [drag, setDrag] = useState<string | null>(null)
  const [over, setOverState] = useState<string | null>(null)
  const act = useRef<Active | null>(null)
  const overRef = useRef<string | null>(null)
  const cb = useRef({ onDrop, accepts })
  cb.current = { onDrop, accepts }

  const setOver = (t: string | null) => { if (overRef.current !== t) { overRef.current = t; setOverState(t) } }

  const finish = (drop: boolean) => {
    const a = act.current
    if (!a) return
    act.current = null
    a.stop()
    a.el.style.transform = ''
    if (!a.on) return
    // Der Klick, den der Browser im selben Durchlauf nach dem Loslassen auslöst, ist kein Tippen
    // (nur echte Klicks; per Tastatur oder Skript ausgelöste bleiben)
    const swallow = (e: Event) => { if (e.isTrusted) { e.stopPropagation(); e.preventDefault() } }
    window.addEventListener('click', swallow, { capture: true })
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0)
    const t = overRef.current
    setDrag(null); setOver(null)
    if (drop && t !== null) cb.current.onDrop(a.id, t)
  }

  useEffect(() => () => finish(false), [])

  const down = (id: string) => (e: PointerEvent) => {
    if (act.current || (e.pointerType === 'mouse' && e.button !== 0) || !e.isPrimary) return
    const el = e.currentTarget as HTMLElement
    const move = (ev: PointerEvent) => {
      const a = act.current
      if (!a || ev.pointerId !== a.pid) return
      const dx = ev.clientX - a.x0, dy = ev.clientY - a.y0
      if (!a.on) {
        if (Math.hypot(dx, dy) < DRAG_START_PX) return
        a.on = true
        try { a.el.setPointerCapture(a.pid) } catch { /* Zeiger schon weg */ }
        setDrag(a.id)
      }
      ev.preventDefault()
      a.el.style.transform = `translate(${dx}px, ${dy}px)`
      const t = hitTarget(scope, ev.clientX, ev.clientY, a.el)
      setOver(t !== null && cb.current.accepts(a.id, t) ? t : null)
    }
    const up = (ev: PointerEvent) => { if (ev.pointerId === act.current?.pid) finish(true) }
    const cancel = (ev: PointerEvent) => { if (ev.pointerId === act.current?.pid) finish(false) }
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !act.current?.on) return
      ev.stopPropagation(); ev.preventDefault(); finish(false)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key, true)
    act.current = {
      id, el, pid: e.pointerId, x0: e.clientX, y0: e.clientY, on: false,
      stop: () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', cancel)
        window.removeEventListener('keydown', key, true)
      },
    }
  }

  return {
    drag, over,
    src: (id, enabled) => (enabled ? { onPointerDown: down(id), 'data-drag': id } : {}),
    srcClass: (id, enabled) => (enabled ? `dnd ${drag === id ? 'lifted' : ''}` : ''),
    tgt: (key) => ({ 'data-dnd': scope, 'data-drop': key }),
    tgtClass: (key) => (drag === null || !accepts(drag, key) ? '' : over === key ? 'dropok dropover' : 'dropok'),
  }
}
