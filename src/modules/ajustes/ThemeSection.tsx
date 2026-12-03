import { useState } from 'react'
import { getTheme, setTheme, type Theme } from '../../lib/theme'

const OPTS: [Theme, string][] = [['light', 'Claro'], ['dark', 'Oscuro'], ['system', 'Automático']]

export function ThemeSection() {
  const [t, setT] = useState<Theme>(getTheme)
  return (
    <fieldset className="segmented">
      <legend className="visually-hidden">Elegir tema</legend>
      {OPTS.map(([k, l]) => (
        <label key={k} className="segmented__opt">
          <input type="radio" name="theme" value={k} checked={t === k} onChange={() => { setT(k); setTheme(k) }} />
          <span>{l}</span>
        </label>
      ))}
    </fieldset>
  )
}
