import { Link2, Send } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { longDate, timeHM, toISODate } from '../../lib/dates'
import { Modal } from '../../ui/Modal'
import { ChannelIcon } from './ChannelIcon'
import { CHANNEL_LABEL } from './channels'
import type { Conversation, Message } from './types'

const PAGE = 30
const clean = (s: string) => s.replace(/[%,()*]/g, ' ').trim()

async function sendError(err: unknown) {
  const ctx = (err as { context?: Response })?.context
  try { const j = await ctx?.json(); if (j?.error) return String(j.error) } catch { /* sin cuerpo */ }
  return 'No se pudo enviar. Revisa la conexión e intenta de nuevo.'
}

/** Hilo en el lugar: leer, responder por el mismo canal y vincular a una ficha. */
export function ThreadSheet({ conversation: c, onClose }: { conversation: Conversation; onClose: () => void }) {
  const [msgs, setMsgs] = useState<Message[] | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const [hasMore, setHasMore] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [linking, setLinking] = useState(false)
  const [client, setClient] = useState(c.client)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    supabase.from('messages').select('id, direction, body, status, sent_at').eq('conversation_id', c.id)
      .order('sent_at', { ascending: false }).limit(limit + 1)
      .then(({ data }) => {
        if (!alive) return
        const rows = (data ?? []) as Message[]
        setHasMore(rows.length > limit)
        setMsgs(rows.slice(0, limit).reverse())
      })
    return () => { alive = false }
  }, [c.id, limit, version])

  useEffect(() => { void supabase.rpc('mark_conversation_read', { p_conversation: c.id }) }, [c.id, version])

  useEffect(() => {
    const ch = supabase.channel(`thread-${c.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${c.id}` }, () => setVersion((v) => v + 1))
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [c.id])

  useEffect(() => { if (limit === PAGE) end.current?.scrollIntoView?.({ block: 'end' }) }, [msgs, limit])

  async function send(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    setError('')
    const { error: err } = await supabase.functions.invoke('meta-send', { body: { conversation_id: c.id, text: body } })
    setSending(false)
    if (err) { setError(await sendError(err)); return }
    setText('')
    setVersion((v) => v + 1)
  }

  return (
    <Modal open wide title={c.contact_name || c.external_id} onClose={onClose}
      footer={
        <form className="composer" onSubmit={send}>
          <label className="visually-hidden" htmlFor="reply">Respuesta</label>
          <textarea id="reply" className="input" rows={1} maxLength={4096} placeholder={`Responder por ${CHANNEL_LABEL[c.channel]}`} value={text}
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia?.('(pointer: fine)').matches) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} />
          <button type="submit" className="btn btn-primary composer__send" aria-label="Enviar" disabled={!text.trim() || sending}>
            <Send size={20} strokeWidth={1.75} aria-hidden />
          </button>
        </form>
      }>
      <div className="thread-head">
        <ChannelIcon channel={c.channel} size={24} />
        <span className="muted">{CHANNEL_LABEL[c.channel]}</span>
        <span className="thread-head__client">
          {client
            ? <Link to={`/clientes?c=${client.id}`} onClick={onClose}>Ficha de {[client.first_names, client.last_name_p].filter(Boolean).join(' ')} →</Link>
            : <button type="button" className="btn-text" onClick={() => setLinking((v) => !v)}><Link2 size={18} strokeWidth={1.75} aria-hidden />Vincular a cliente</button>}
        </span>
      </div>
      {linking && !client && <LinkClient conversationId={c.id} onLinked={(cl) => { setClient(cl); setLinking(false) }} />}
      {error && <p className="alert" role="alert">{error}</p>}

      {msgs === null ? <p className="muted">Cargando mensajes…</p> : (
        <div className="thread" aria-label="Mensajes">
          {hasMore && <button type="button" className="btn btn-ghost thread__more" onClick={() => setLimit((l) => l + PAGE)}>Ver anteriores</button>}
          {msgs.map((m, i) => {
            const day = toISODate(new Date(m.sent_at))
            const sep = i === 0 || day !== toISODate(new Date(msgs[i - 1].sent_at))
            return (
              <div key={m.id} className="thread__group">
                {sep && <p className="thread__day small muted">{longDate(day)}</p>}
                <div className="bubble" data-dir={m.direction}>
                  <p>{m.body}</p>
                  <span className="bubble__meta num">{timeHM(m.sent_at)}{m.direction === 'out' && m.status === 'failed' ? ' · no enviado' : ''}</span>
                </div>
              </div>
            )
          })}
          <div ref={end} />
        </div>
      )}
      {c.channel === 'whatsapp' && <p className="small muted">WhatsApp solo permite responder dentro de 24 horas desde el último mensaje de la persona.</p>}
    </Modal>
  )
}

type Hit = { id: string; first_names: string; last_name_p: string | null; phone: string | null }

function LinkClient({ conversationId, onLinked }: { conversationId: string; onLinked: (c: Hit) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    const term = clean(q)
    if (term.length < 2) return
    const t = setTimeout(() => {
      supabase.from('clients').select('id, first_names, last_name_p, phone')
        .or(`first_names.ilike.%${term}%,last_name_p.ilike.%${term}%,phone.ilike.%${term}%`).limit(6)
        .then(({ data }) => setHits((data ?? []) as Hit[]))
    }, 200)
    return () => clearTimeout(t)
  }, [q])
  async function pick(c: Hit) {
    const { error: err } = await supabase.rpc('link_conversation_client', { p_conversation: conversationId, p_client: c.id })
    if (err) { setError('No se pudo vincular.'); return }
    onLinked(c)
  }
  const shown = clean(q).length >= 2 ? hits : []
  return (
    <div className="field combo">
      <label htmlFor="link-q">Buscar cliente</label>
      <input id="link-q" className="input" autoComplete="off" placeholder="Nombre o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <small className="field-error">{error}</small>}
      {shown.length > 0 && (
        <ul role="listbox" className="combo__list" aria-label="Clientes encontrados">
          {shown.map((h) => (
            <li key={h.id} role="option" aria-selected={false} className="combo__opt" onClick={() => pick(h)}>
              <span>{[h.first_names, h.last_name_p].filter(Boolean).join(' ')}</span>
              {h.phone && <small className="muted num">{h.phone}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
