// Fechas de calendario en la hora local del teléfono (la clínica opera en Chile).
const pad = (n: number) => String(n).padStart(2, '0')

export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayISO = () => toISODate(new Date())
export const fromISODate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (iso: string, n: number) => { const d = fromISODate(iso); d.setDate(d.getDate() + n); return toISODate(d) }

/** [inicio, fin) del día local, en ISO UTC para consultar timestamptz. */
export const dayRange = (iso: string) => [fromISODate(iso).toISOString(), fromISODate(addDays(iso, 1)).toISOString()] as const

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const LONG = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })
const WEEKDAY = new Intl.DateTimeFormat('es-CL', { weekday: 'long' })
const HM = new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const longDate = (iso: string) => cap(LONG.format(fromISODate(iso)))
export const timeHM = (ts: string) => HM.format(new Date(ts))

export function relativeDay(iso: string) {
  const t = todayISO()
  if (iso === t) return 'Hoy'
  if (iso === addDays(t, 1)) return 'Mañana'
  if (iso === addDays(t, -1)) return 'Ayer'
  return cap(WEEKDAY.format(fromISODate(iso)))
}

const CLP = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 })
export const clp = (n: number) => CLP.format(n)
