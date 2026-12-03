import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { usePersisted } from '../../lib/persist'
import { timeHM, toISODate, todayISO } from '../../lib/dates'
import { Page } from '../../shell/Page'
import { ChannelIcon } from './ChannelIcon'
import { CHANNEL_LABEL, type Channel } from './channels'
import { ThreadSheet } from './ThreadSheet'
import type { Conversation } from './types'
import './inbox.css'

const FILTERS: [Channel | '', string][] = [['', 'Todos'], ['whatsapp', 'WhatsApp'], ['instagram', 'Instagram'], ['messenger', 'Messenger']]
const SHORT = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' })
const when = (ts: string | null) => (!ts ? '' : toISODate(new Date(ts)) === todayISO() ? timeHM(ts) : SHORT.format(new Date(ts)))

/** S7: WhatsApp, Instagram y Messenger en una sola lista, en tiempo real. */
export function Inbox() {
  const { can } = useAuth()
  const [canal, setCanal] = usePersisted<Channel | ''>('inbox.canal', '')
  const [convs, setConvs] = useState<Conversation[] | null>(null)
  const [connected, setConnected] = useState<boolean | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let alive = true
    supabase.from('conversations')
      .select('id, channel, external_id, contact_name, client_id, client:clients(id, first_names, last_name_p), last_message_at, last_message_preview, unread_count')
      .order('last_message_at', { ascending: false, nullsFirst: false }).limit(200)
      .then(({ data }) => { if (alive) setConvs((data ?? []) as unknown as Conversation[]) })
    return () => { alive = false }
  }, [version])

  useEffect(() => {
    const ch = supabase.channel('inbox-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => setVersion((v) => v + 1))
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [])

  useEffect(() => {
    if (!can('manage.meta')) return
    supabase.from('meta_connection').select('whatsapp_connected, instagram_connected, messenger_connected').maybeSingle()
      .then(({ data }) => {
        const d = data as Record<string, boolean> | null
        setConnected(!!d && (d.whatsapp_connected || d.instagram_connected || d.messenger_connected))
      })
  }, [can])

  const sorted = useMemo(() => [...(convs ?? [])]
    .sort((a, b) => (b.last_message_at ?? '').localeCompare(a.last_message_at ?? '')), [convs])
  const shown = sorted.filter((c) => !canal || c.channel === canal)
  const unread = sorted.reduce((a, c) => a + c.unread_count, 0)

  return (
    <Page title="Inbox" sub={unread ? `${unread} ${unread === 1 ? 'mensaje sin leer' : 'mensajes sin leer'}` : 'WhatsApp, Instagram y Messenger juntos'}>
      <fieldset className="segmented segmented--channels">
        <legend className="visually-hidden">Canal</legend>
        {FILTERS.map(([k, l]) => (
          <label key={k || 'all'} className="segmented__opt">
            <input type="radio" name="inbox-canal" value={k} checked={canal === k} onChange={() => setCanal(k)} aria-label={l} />
            <span>{k ? <ChannelIcon channel={k} size={24} /> : l}</span>
          </label>
        ))}
      </fieldset>

      {convs === null ? <ul className="convs" aria-busy="true">{[0, 1, 2].map((i) => <li key={i} className="conv conv--ghost" />)}</ul>
        : shown.length === 0 ? (
          <div className="empty">
            {sorted.length === 0 && connected === false
              ? <><p>Conecta Meta en Ajustes para recibir mensajes</p><Link className="btn btn-primary" to="/ajustes#meta">Ir a Ajustes</Link></>
              : <p>{canal ? `Sin conversaciones de ${CHANNEL_LABEL[canal]}` : 'Cuando lleguen mensajes de WhatsApp, Instagram o Facebook aparecerán aquí.'}</p>}
          </div>
        ) : (
          <ul className="convs" aria-label="Conversaciones" data-motion>
            {shown.map((c) => (
              <li key={c.id}>
                <button type="button" className="conv" data-unread={c.unread_count > 0 || undefined} onClick={() => setOpen(c.id)}>
                  <span className="conv__icon"><ChannelIcon channel={c.channel} size={40} /></span>
                  <span className="conv__main">
                    <span className="conv__top">
                      <span className="conv__name">{c.contact_name || c.external_id}</span>
                      <span className="conv__time num">{when(c.last_message_at)}</span>
                    </span>
                    <span className="conv__bottom">
                      <span className="conv__preview">{c.last_message_preview ?? ''}</span>
                      {c.unread_count > 0 && <span className="conv__badge num" aria-label={`${c.unread_count} sin leer`}>{c.unread_count}</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      {open && <ThreadSheet conversation={sorted.find((c) => c.id === open)!} onClose={() => setOpen(null)} />}
    </Page>
  )
}
