// @vitest-environment node
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

// Carga public/sw.js en un "service worker" falso y dispara fetch.
function loadSw() {
  const listeners: Record<string, (e: unknown) => void> = {}
  const self = { location: { origin: 'https://agenda.esteticagirardi.com' }, addEventListener: (t: string, f: (e: unknown) => void) => { listeners[t] = f }, skipWaiting: vi.fn(), clients: { claim: vi.fn() } }
  const caches = { match: vi.fn(async () => undefined), open: vi.fn(async () => ({ put: vi.fn(), addAll: vi.fn() })), keys: vi.fn(async () => []), delete: vi.fn() }
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, fetch: vi.fn(async () => new Response('ok')), URL, Response, Promise })
  return (url: string, mode = 'cors', method = 'GET') => {
    const respondWith = vi.fn()
    listeners.fetch({ request: { url, mode, method }, respondWith })
    return respondWith
  }
}

describe('T14 service worker', () => {
  it('nunca intercepta Supabase ni otros orígenes ni escrituras', () => {
    const fire = loadSw()
    expect(fire('https://sfjrukybjpzzocyalgeg.supabase.co/rest/v1/clients')).not.toHaveBeenCalled()
    expect(fire('wss://sfjrukybjpzzocyalgeg.supabase.co/realtime/v1')).not.toHaveBeenCalled()
    expect(fire('https://agenda.esteticagirardi.com/api', 'cors', 'POST')).not.toHaveBeenCalled()
  })
  it('sirve el shell estático: navegaciones y /_next/static', () => {
    const fire = loadSw()
    expect(fire('https://agenda.esteticagirardi.com/clientes', 'navigate')).toHaveBeenCalled()
    expect(fire('https://agenda.esteticagirardi.com/_next/static/chunks/main-abc.js')).toHaveBeenCalled()
  })
})
