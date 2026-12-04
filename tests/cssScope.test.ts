// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const files = walk('src')
const classesIn = (css: string) => new Set([...css.matchAll(/\.([a-z][a-z0-9_-]*)/g)].map((m) => m[1]))
const globalCss = files.filter((f) => /src[\\/](index\.css|ui[\\/]|shell[\\/])/.test(f) && f.endsWith('.css')).map((f) => readFileSync(f, 'utf8')).join('\n')
const global = classesIn(globalCss)

describe('P1 estilos compartidos', () => {
  it('cada clase que usa un módulo está en el CSS global o en el CSS del propio módulo', () => {
    const missing: string[] = []
    for (const f of files.filter((x) => x.endsWith('.tsx') && !x.includes('.test.') && /modules[\\/]/.test(x))) {
      const dir = dirname(f)
      const own = classesIn(files.filter((x) => dirname(x) === dir && x.endsWith('.css')).map((x) => readFileSync(x, 'utf8')).join('\n'))
      const src = readFileSync(f, 'utf8')
      const all = files.filter((x) => x.endsWith('.css')).map((x) => [x, classesIn(readFileSync(x, 'utf8'))] as const)
      for (const m of src.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\}|\{[^}]*?'([^']+)'[^}]*?\})/g)) {
        for (const cl of (m[1] ?? m[2] ?? m[3] ?? '').split(/\s+/).filter((c) => /^[a-z][a-z0-9_-]*$/.test(c))) {
          if (global.has(cl) || own.has(cl)) continue
          if (all.some(([, set]) => set.has(cl))) missing.push(`${f}: .${cl}`)
        }
      }
    }
    expect(missing).toEqual([])
  })
})

describe('P2 contraste de controles', () => {
  it('el toggle apagado no usa el borde claro como fondo', () => {
    const css = readFileSync('src/ui/toggle.css', 'utf8')
    expect(css).not.toMatch(/\.toggle__switch\s*\{[^}]*background:\s*var\(--border-strong\)/)
  })
})

describe('P3 cita sin franja lateral', () => {
  it('la tarjeta de cita no usa border-left', () => {
    expect(readFileSync('src/modules/agenda/agenda.css', 'utf8')).not.toMatch(/border-left/)
  })
})
