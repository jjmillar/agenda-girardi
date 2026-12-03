import { useEffect, useState } from 'react'

// "Instalar la app" (S9): Android/escritorio usan beforeinstallprompt; iOS no lo tiene y necesita instrucciones.
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let deferred: BIPEvent | null = null
let installedNow = false
let listening = false
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export function initInstall() {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as BIPEvent; emit() })
  window.addEventListener('appinstalled', () => { installedNow = true; deferred = null; emit() })
}

/** Solo para tests. */
export function resetInstallState() { deferred = null; installedNow = false; emit() }

export type Platform = 'ios' | 'android' | 'desktop'
export function platform(): Platform {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  return 'desktop'
}
const standalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export function useInstall() {
  const [, force] = useState(0)
  useEffect(() => {
    initInstall()
    const f = () => force((n) => n + 1)
    subs.add(f)
    return () => { subs.delete(f) }
  }, [])
  return {
    platform: platform(),
    installed: installedNow || standalone(),
    canPrompt: !!deferred,
    prompt: async () => {
      const d = deferred
      if (!d) return false
      await d.prompt()
      const { outcome } = await d.userChoice
      deferred = null
      emit()
      return outcome === 'accepted'
    },
  }
}
