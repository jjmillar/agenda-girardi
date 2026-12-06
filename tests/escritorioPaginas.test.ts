// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Contenido de los bloques @media (min-width: 1024px) { ... }, con llaves anidadas.
const desktop = (css: string) => {
  const out: string[] = []
  for (const m of css.matchAll(/@media\s*\(\s*min-width:\s*1024px\s*\)\s*\{/g)) {
    let depth = 1, i = m.index! + m[0].length
    const start = i
    while (depth && i < css.length) { if (css[i] === '{') depth++; else if (css[i] === '}') depth--; i++ }
    out.push(css.slice(start, i - 1))
  }
  return out.join('\n')
}
const outsideDesktop = (css: string) => css.replace(/@media\s*\(\s*min-width:\s*1024px\s*\)\s*\{[\s\S]*$/, '')

describe('T2 escritorio: agenda y contabilidad', () => {
  it('S4: desde 1024 px la cita ocupa un renglón (hora | cliente | servicio | profesional · sede | estado); en móvil sigue en dos líneas', () => {
    const css = readFileSync('src/modules/agenda/agenda.css', 'utf8')
    const d = desktop(css)
    expect(d).toMatch(/\.appt\s*\{[^}]*grid-template-areas:\s*'time client svc pro chip'/)
    expect(d).toMatch(/\.appt__meta\s*\{[^}]*display:\s*contents/)
    expect(outsideDesktop(css)).toMatch(/grid-template-areas:\s*'time client chip'\s*'time meta meta'/)
  })

  it('S5: Contabilidad pone el resumen y las categorías a la izquierda y las listas a la derecha, sin cambiar el orden móvil', () => {
    const tsx = readFileSync('src/modules/contabilidad/Contabilidad.tsx', 'utf8')
    const side = tsx.indexOf('className="books-side"'), main = tsx.indexOf('className="books-main"')
    expect(tsx).toContain('className="books-grid"')
    expect(side).toBeGreaterThan(-1)
    expect(main).toBeGreaterThan(side)
    const between = tsx.slice(side, main)
    expect(between).toContain('Resumen del mes')
    expect(between).toContain('Por categoría')
    const after = tsx.slice(main)
    expect(after).toContain('Movimientos')
    expect(after).toContain('<DevolucionesSection />')
    const d = desktop(readFileSync('src/modules/contabilidad/contabilidad.css', 'utf8'))
    expect(d).toMatch(/\.books-grid\s*\{[^}]*grid-template-columns:\s*24rem minmax\(0, 1fr\)/)
    expect(d).toMatch(/\.books-side\s*\{[^}]*position:\s*sticky/)
  })
})
