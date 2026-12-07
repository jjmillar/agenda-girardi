import { readPersisted, writePersisted } from './persist'

export type Theme = 'light' | 'dark' | 'system'

const dark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false

export const getTheme = (): Theme => readPersisted<Theme>('theme', 'light')

/** Claro por defecto (uso en la clínica, de día); oscuro o "como el teléfono" desde Ajustes. */
export function applyTheme(t: Theme = getTheme()) {
  const resolved = t === 'system' ? (dark() ? 'dark' : 'light') : t
  document.documentElement.dataset.theme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0d1524' : '#f4f7fc')
}

export function setTheme(t: Theme) {
  writePersisted('theme', t)
  applyTheme(t)
}

