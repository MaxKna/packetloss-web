import { createContext } from 'preact'
import { useContext, useEffect, useState } from 'preact/hooks'
import type { Engine } from '../kernel/engine'
import { K, type Tint, type Token } from '../kernel/palette'

export const EngineCtx = createContext<Engine | null>(null)
export const DarkCtx = createContext(false)

export function useE(): Engine {
  const E = useContext(EngineCtx)
  if (!E) throw new Error('Engine fehlt')
  return E
}

/** Hell oder dunkel nach Systemeinstellung, live */
export function useSystemDark(): boolean {
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
  const [dark, setDark] = useState(mq?.matches ?? false)
  useEffect(() => {
    if (!mq) return
    const f = () => setDark(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  return dark
}

export type Palette = Record<Token, string>

/** Farbwert für das aktuelle Erscheinungsbild */
export function useTint(): (t: Tint) => string {
  const dark = useContext(DarkCtx)
  return (t: Tint) => (dark ? t.dark : t.light)
}

/** Alle Design-Tokens als Hexwerte (für SVG) */
export function useK(): Palette {
  const dark = useContext(DarkCtx)
  const out = {} as Palette
  for (const k of Object.keys(K) as Token[]) out[k] = dark ? K[k].dark : K[k].light
  return out
}

/** Hexfarbe mit Deckkraft */
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}
