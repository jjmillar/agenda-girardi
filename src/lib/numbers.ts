// Números escritos a la chilena: "40.000" = 40000, "1,5" = 1.5.
export const parseCLP = (s: string) => { const n = Number(s.replace(/[$.\s]/g, '')); return Number.isFinite(n) ? Math.round(n) : NaN }
export const parseQty = (s: string) => { const t = s.trim().replace(/\s/g, '').replace(',', '.'); return t === '' ? NaN : Number(t) }
const Q = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 })
export const qty = (n: number | string) => Q.format(Number(n))
