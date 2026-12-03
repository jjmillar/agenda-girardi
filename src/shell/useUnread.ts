import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/** Mensajes sin leer del inbox, en tiempo real, para el punto del menú flotante. */
export function useUnread(enabled: boolean) {
  const [n, setN] = useState(0)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    supabase.from('conversations').select('unread_count').gt('unread_count', 0)
      .then(({ data }) => { if (alive) setN(((data ?? []) as { unread_count: number }[]).reduce((a, r) => a + r.unread_count, 0)) })
    return () => { alive = false }
  }, [enabled, version])
  useEffect(() => {
    if (!enabled) return
    const ch = supabase.channel('unread')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => setVersion((v) => v + 1))
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [enabled])
  return enabled ? n : 0
}
