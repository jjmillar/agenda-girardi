// RUT chileno: misma regla que public.rut_valido en la base (la base es la autoridad; esto avisa antes de enviar).
const clean = (r: string) => r.replace(/[.\s-]/g, '').toUpperCase()

export function rutValido(r: string) {
  const c = clean(r)
  if (!/^\d{7,8}[\dK]$/.test(c)) return false
  const body = c.slice(0, -1)
  let sum = 0
  let mul = 2
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * mul
    mul = mul === 7 ? 2 : mul + 1
  }
  const dv = 11 - (sum % 11)
  const expected = dv === 11 ? '0' : dv === 10 ? 'K' : String(dv)
  return c.slice(-1) === expected
}

export function rutFormato(r: string) {
  const c = clean(r)
  if (c.length < 2) return r
  const body = c.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${body}-${c.slice(-1)}`
}
