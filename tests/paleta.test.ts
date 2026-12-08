// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const cssFiles = walk('src').filter((f) => f.endsWith('.css'))
const css = cssFiles.map((f) => readFileSync(f, 'utf8')).join('\n')
const index = readFileSync('src/index.css', 'utf8')
const block = (src: string, sel: RegExp) => src.match(new RegExp(sel.source + String.raw`\s*\{([^}]*)\}`))?.[1] ?? ''
/** Reglas CSS (selector → cuerpo) de todos los archivos, sin comentarios. */
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim(), m[2]] as const)

describe('U1 paleta blanco, azul y dorado', () => {
  it('claro: fondo blanco, dorado definido y sin celeste', () => {
    const light = block(index, /:root/)
    expect(light).toMatch(/--bg:\s*#fff(fff)?;/i)
    expect(light).toMatch(/--gold:/)
    expect(light).toMatch(/--gold-line:/)
    expect(css.toLowerCase()).not.toContain('#41abe2')
  })
  it('oscuro también define el dorado', () => {
    const dark = block(index, /:root\[data-theme='dark'\]/)
    expect(dark).toMatch(/--gold:/)
    expect(dark).toMatch(/--gold-line:/)
  })
  it('el dorado nunca es color de texto (solo bordes, filetes, adornos e íconos)', () => {
    const offenders = rules.filter(([sel, body]) => /(^|[\s;])color:\s*var\(--gold/.test(body) && !/svg|icon/.test(sel)).map(([s]) => s)
    expect(offenders).toEqual([])
  })
})

describe('U2 listas sin tarjetas', () => {
  const rows = ['appt', 'client', 'svc', 'stock-row', 'conv', 'move', 'refund', 'gc', 'acc']
  it.each(rows)('.%s es un renglón: sin caja con borde y radio', (cls) => {
    const body = rules.filter(([sel]) => sel.split(',').some((s) => s.trim() === '.' + cls)).map(([, b]) => b).join(';')
    expect(body, `.${cls} no encontrado`).not.toBe('')
    expect(body).not.toMatch(/border:\s*1px solid/)
    expect(body).not.toMatch(/border-radius:\s*(14px|var\(--radius\))/)
  })
})

describe('U3 estados sin píldora', () => {
  it('.chip no tiene fondo de color', () => {
    const chips = rules.filter(([sel]) => /\.chip(\[|\s*$|--)/.test(sel) && !/::before/.test(sel)).map(([, b]) => b).join(';')
    expect(chips).not.toMatch(/background:\s*(color-mix|var\(--(danger-bg|surface-alt)\))/)
  })
})

describe('U4 voz serif autoalojada', () => {
  it('Cormorant Garamond se importa del paquete local y los títulos la usan', () => {
    expect(readFileSync('app/layout.tsx', 'utf8')).toContain("@fontsource-variable/cormorant-garamond")
    expect(index).toMatch(/--serif:\s*'Cormorant Garamond Variable'/)
    expect(block(readFileSync('src/shell/page.css', 'utf8'), /\.page__title/)).toMatch(/font-family:\s*var\(--serif\)/)
  })
})

describe('U6 vacíos', () => {
  it('.empty global sin caja punteada y con aire', () => {
    const body = block(readFileSync('src/shell/page.css', 'utf8'), /\.empty/)
    expect(body).not.toMatch(/dashed/)
    expect(body).toMatch(/gap:/)
  })
})
