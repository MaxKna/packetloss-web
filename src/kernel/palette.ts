// Design-Tokens aus Theme.swift (Prototyp v9): je Farbe ein Wert für hell und dunkel.

import type { Brand } from './content'

export interface Tint { light: string; dark: string }
const t = (light: string, dark: string): Tint => ({ light, dark })

export const K = {
  bg: t('#F6F7F9', '#0C0E12'),
  surface: t('#FFFFFF', '#14171D'),
  sunk: t('#EEF0F3', '#101318'),
  ink: t('#0F1115', '#E7E9EE'),
  ink2: t('#2B2F36', '#C9CDD5'),
  muted: t('#646B78', '#8C93A1'),
  faint: t('#9AA0AB', '#5D6370'),
  line: t('#E3E6EB', '#21252D'),
  line2: t('#CDD2DA', '#323843'),
  ok: t('#1F7A4D', '#4BBE7E'),
  okSoft: t('#E3F2E9', '#13261B'),
  bad: t('#B4323A', '#F0676E'),
  badSoft: t('#FBE7E8', '#2C1518'),
  warn: t('#9A6208', '#E0A445'),
  warnSoft: t('#FAF0DC', '#2A2113'),
  accent: t('#4F5BD5', '#8B95F2'),
  codeBg: t('#F1F3F6', '#101318'),
  kw: t('#4F5BD5', '#8B95F2'),
  num: t('#A0560B', '#E8A050'),
} as const

export type Token = keyof typeof K

const PATHS: Record<string, Tint> = {
  algo: t('#4F5BD5', '#8B95F2'),
  web: t('#0E8579', '#3CC1B2'),
  db: t('#B83A68', '#E27AA1'),
  sys: t('#B0600A', '#E8A050'),
  tools: t('#7448D0', '#A98BF0'),
  arch: t('#3B7F4B', '#6FC283'),
  net: t('#1D6FB8', '#6CB2F0'),
}

export function pathTint(c: string): Tint {
  return PATHS[c] ?? K.accent
}

const hex6 = (h: string) => /^[0-9a-fA-F]{6}$/.test(h)

/** Markenfarbe eines Add-ons, mit eigener Variante für dunkel */
export function brandTint(b: Brand): Tint {
  return { light: hex6(b.color) ? `#${b.color}` : '#4F5BD5', dark: hex6(b.colorDark) ? `#${b.colorDark}` : '#8B95F2' }
}
