import { useEffect, useState } from 'react'

type Store = 'local' | 'session'
const PREFIX = 'ag.'

const storage = (s: Store) => (s === 'local' ? window.localStorage : window.sessionStorage)

export function readPersisted<T>(key: string, initial: T, store: Store = 'local'): T {
  try {
    const raw = storage(store).getItem(PREFIX + key)
    return raw === null ? initial : (JSON.parse(raw) as T)
  } catch {
    return initial
  }
}

export function writePersisted<T>(key: string, value: T, store: Store = 'local') {
  try {
    storage(store).setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    /* almacenamiento lleno o bloqueado: el estado sigue en memoria */
  }
}

/** Estado de UI que sobrevive al salir y volver: preferencias en local, fecha/búsqueda en session. */
export function usePersisted<T>(key: string, initial: T, store: Store = 'local') {
  const [value, setValue] = useState<T>(() => readPersisted(key, initial, store))
  useEffect(() => writePersisted(key, value, store), [key, value, store])
  return [value, setValue] as const
}
