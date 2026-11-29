// Hinweis „Für heute hast du genug Neues“: statt einer Sperre vor einer neuen Lektion über dem Tagesbudget
import { useEffect, useRef } from 'preact/hooks'
import { useE } from './ctx'
import { Btn } from './bits'

export function BudgetHintView() {
  const E = useE()
  const h = E.hint!
  const first = useRef<HTMLDivElement>(null)
  useEffect(() => {
    first.current?.querySelector('button')?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); E.resolveHint('later') } }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])
  return (
    <div class="scrim" onClick={(e) => { if (e.target === e.currentTarget) E.resolveHint('later') }}>
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="hint-t" aria-describedby="hint-d" ref={first}>
        <h2 class="h2" id="hint-t" style={{ fontSize: '19px' }}>Für heute hast du genug Neues</h2>
        <p class="lead" id="hint-d">
          Du hast heute schon {h.n} neue Konzepte gelernt. Morgen sitzt Neues besser.
          {h.due > 0 && <> Erst {h.due} {h.due === 1 ? 'Wiederholung' : 'Wiederholungen'}?</>}
        </p>
        <div class="btns">
          {h.due > 0 && <Btn onClick={() => E.resolveHint('review')}>Wiederholen</Btn>}
          <Btn s={h.due > 0 ? 'outline' : 'primary'} onClick={() => E.resolveHint('go')}>Trotzdem weiter</Btn>
          <Btn s="outline" onClick={() => E.resolveHint('later')}>Später</Btn>
        </div>
      </div>
    </div>
  )
}
