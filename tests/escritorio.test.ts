// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function getMediaQueries(css: string): string[] {
  const matches: string[] = []
  const regex = /@media\s*\(\s*min-width\s*:\s*1024px\s*\)\s*\{([\s\S]*?\n\})/g
  let match
  while ((match = regex.exec(css)) !== null) {
    matches.push(match[1])
  }
  return matches
}

describe('T1 Escritorio S1, S2, S3 (S1: Página ancha, S2: Listas en grilla, S3: Filtros a su medida)', () => {
  it('S1: page.css mantiene max-width 46rem base y define max-width 80rem, --page-x: 40px y acciones de cabecera a 1024px', () => {
    const css = readFileSync('src/shell/page.css', 'utf8')
    // Base fuera de media query
    expect(css).toMatch(/\.page\s*\{[^}]*max-width:\s*46rem/)
    
    const mediaBlocks = getMediaQueries(css)
    const combinedMedia = mediaBlocks.join('\n')
    expect(combinedMedia).toMatch(/max-width:\s*80rem/)
    expect(combinedMedia).toMatch(/--page-x:\s*40px/)
    expect(combinedMedia).toMatch(/page__head/)
    expect(combinedMedia).toMatch(/page__actions/)
  })

  it('S2: Las listas equivalentes (.clients, .stock, .svcs, .convs, .refunds) usan grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr)) y align-items: start a partir de 1024px', () => {
    const clientsCss = readFileSync('src/modules/clientes/clientes.css', 'utf8')
    const stockCss = readFileSync('src/modules/inventario/inventario.css', 'utf8')
    const svcsCss = readFileSync('src/modules/servicios/servicios.css', 'utf8')
    const inboxCss = readFileSync('src/modules/inbox/inbox.css', 'utf8')
    const refundsCss = readFileSync('src/modules/devoluciones/devoluciones.css', 'utf8')
    const ajustesCss = readFileSync('src/modules/ajustes/ajustes.css', 'utf8')

    const checkGrid = (css: string, selector: string) => {
      const media = getMediaQueries(css).join('\n')
      expect(media).toContain(selector)
      expect(media).toMatch(/grid-template-columns:\s*repeat\(auto-fill,\s*minmax\(22rem,\s*1fr\)\)/)
      expect(media).toMatch(/align-items:\s*start/)
    }

    checkGrid(clientsCss, '.clients')
    checkGrid(stockCss, '.stock')
    checkGrid(svcsCss, '.svcs')
    checkGrid(inboxCss, '.convs')
    checkGrid(refundsCss, '.refunds')

    // Ajustes (.accs) a dos columnas
    const ajustesMedia = getMediaQueries(ajustesCss).join('\n')
    expect(ajustesMedia).toContain('.accs')
    expect(ajustesMedia).toMatch(/grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/)
    expect(ajustesMedia).toMatch(/align-items:\s*start/)
  })

  it('S3: El buscador (.search) y los selectores de filtro (#inv-sede, #rf-filter) tienen max-width: 24rem desde 1024px', () => {
    const clientsCss = readFileSync('src/modules/clientes/clientes.css', 'utf8')
    const stockCss = readFileSync('src/modules/inventario/inventario.css', 'utf8')
    const refundsCss = readFileSync('src/modules/devoluciones/devoluciones.css', 'utf8')

    const clientsMedia = getMediaQueries(clientsCss).join('\n')
    const stockMedia = getMediaQueries(stockCss).join('\n')
    const refundsMedia = getMediaQueries(refundsCss).join('\n')

    expect(clientsMedia).toContain('.search')
    expect(clientsMedia).toMatch(/max-width:\s*24rem/)

    expect(stockMedia).toContain('#inv-sede')
    expect(stockMedia).toMatch(/max-width:\s*24rem/)

    expect(refundsMedia).toContain('#rf-filter')
    expect(refundsMedia).toMatch(/max-width:\s*24rem/)
  })
})
