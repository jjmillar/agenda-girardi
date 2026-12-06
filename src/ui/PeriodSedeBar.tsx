import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { MouseEvent } from 'react'
import { fromISODate } from '../lib/dates'
import './periodSedeBar.css'

interface Props {
  kind: 'day' | 'month'
  /** YYYY-MM-DD (día) o YYYY-MM (mes). */
  value: string
  onChange: (v: string) => void
  onStep: (delta: -1 | 1) => void
  sede: string
  sedes: { id: string; name: string }[]
  onSede: (id: string) => void
  sedeId: string
}

const WD = new Intl.DateTimeFormat('es-CL', { weekday: 'short' })
const MON = new Intl.DateTimeFormat('es-CL', { month: 'short' })
const clean = (s: string) => s.replace(/\./g, '')
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** «Dom 6 dic» o «Dic 2026»: el título de la página ya trae la fecha completa. */
function shortPeriod(kind: Props['kind'], value: string) {
  if (kind === 'month') {
    const [y, m] = value.split('-').map(Number)
    return `${cap(clean(MON.format(new Date(y, m - 1, 1))))} ${y}`
  }
  const d = fromISODate(value)
  return `${cap(clean(WD.format(d)))} ${d.getDate()} ${clean(MON.format(d))}`
}

// Abre el selector nativo también en escritorio (en el celular ya lo abre el toque).
const openPicker = (e: MouseEvent<HTMLInputElement>) => {
  try { e.currentTarget.showPicker?.() } catch { /* el navegador abre el suyo */ }
}

/** Día o mes con flechas y la sede, en un solo control y un solo renglón (Agenda, Contabilidad). */
export function PeriodSedeBar({ kind, value, onChange, onStep, sede, sedes, onSede, sedeId }: Props) {
  const unit = kind === 'day' ? 'Día' : 'Mes'
  return (
    <div className="psbar" role="group" aria-label={kind === 'day' ? 'Día y sede' : 'Mes y sede'}>
      <button type="button" className="psbar__step" aria-label={`${unit} anterior`} onClick={() => onStep(-1)}>
        <ChevronLeft size={22} strokeWidth={1.75} aria-hidden />
      </button>
      <label className="psbar__date num">
        <span aria-hidden>{shortPeriod(kind, value)}</span>
        <input type={kind === 'day' ? 'date' : 'month'} className="psbar__native" aria-label={kind === 'day' ? 'Elegir día' : 'Elegir mes'}
          value={value} onClick={openPicker} onChange={(e) => e.target.value && onChange(e.target.value)} />
      </label>
      <button type="button" className="psbar__step" aria-label={`${unit} siguiente`} onClick={() => onStep(1)}>
        <ChevronRight size={22} strokeWidth={1.75} aria-hidden />
      </button>
      <span className="psbar__sep" aria-hidden />
      <label className="visually-hidden" htmlFor={sedeId}>Sede</label>
      <select id={sedeId} className="psbar__sede" value={sede} onChange={(e) => onSede(e.target.value)}>
        <option value="">Todas las sedes</option>
        {sedes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </div>
  )
}
