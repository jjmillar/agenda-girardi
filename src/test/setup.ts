import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// next/navigation y next/link simulados sobre el historial de jsdom: los componentes navegan como en el navegador.
vi.mock('next/navigation', async () => {
  const { useMemo, useSyncExternalStore } = await import('react')
  const subs = new Set<() => void>()
  const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
  const go = (url: string, replace = false) => {
    if (replace) window.history.replaceState({}, '', url)
    else window.history.pushState({}, '', url)
    subs.forEach((f) => f())
  }
  const router = { push: (u: string) => go(u), replace: (u: string) => go(u, true), back: () => window.history.back(), forward() {}, refresh() {}, prefetch() {} }
  return {
    useRouter: () => router,
    usePathname: () => useSyncExternalStore(subscribe, () => window.location.pathname),
    useSearchParams: () => {
      const search = useSyncExternalStore(subscribe, () => window.location.search)
      return useMemo(() => new URLSearchParams(search), [search])
    },
    redirect: (u: string) => go(u, true),
  }
})

vi.mock('next/link', async () => {
  const { createElement } = await import('react')
  type P = { href: string; onClick?: (e: MouseEvent) => void; children?: unknown; [k: string]: unknown }
  return {
    default: ({ href, onClick, children, ...rest }: P) => createElement('a', {
      ...rest, href,
      onClick: (e: MouseEvent) => { onClick?.(e); if (!e.defaultPrevented) { e.preventDefault(); window.history.pushState({}, '', href) } },
    }, children as never),
  }
})

afterEach(() => {
  if (typeof window === 'undefined') return // tests de base de datos y Meta corren en node
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState({}, '', '/')
})

// jsdom no implementa scrollIntoView (los pop-ups llevan el foco al primer error).
if (typeof window !== 'undefined' && !Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
