import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Toggle } from '../../ui/Toggle'

interface Conn { whatsapp_connected: boolean; instagram_connected: boolean; messenger_connected: boolean; page_name: string | null; whatsapp_number: string | null }
const WEBHOOK = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/functions/v1/meta-webhook`
const SECRETS = ['META_APP_SECRET', 'META_VERIFY_TOKEN', 'WHATSAPP_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'META_PAGE_TOKEN']

/** S7: estado de la conexión y pasos. Los tokens nunca pasan por la app: viven como secretos de Supabase. */
export function MetaSection() {
  const [c, setC] = useState<Conn | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.from('meta_connection').select('whatsapp_connected, instagram_connected, messenger_connected, page_name, whatsapp_number').maybeSingle()
      .then(({ data }) => setC((data as Conn) ?? null))
  }, [])

  async function save(patch: Partial<Conn>) {
    if (!c) return
    const next = { ...c, ...patch }
    setC(next)
    const { error: err } = await supabase.from('meta_connection').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', 1)
    setError(err ? 'No se pudo guardar.' : '')
  }

  if (!c) return <p className="muted">Cargando…</p>
  return (
    <>
      {error && <p className="alert" role="alert">{error}</p>}
      <Toggle label="WhatsApp" hint={c.whatsapp_number || 'Número de WhatsApp Business'} checked={c.whatsapp_connected} onChange={(v) => void save({ whatsapp_connected: v })} />
      <Toggle label="Instagram" hint={c.page_name || 'Cuenta profesional vinculada a la página'} checked={c.instagram_connected} onChange={(v) => void save({ instagram_connected: v })} />
      <Toggle label="Messenger" hint={c.page_name || 'Página de Facebook'} checked={c.messenger_connected} onChange={(v) => void save({ messenger_connected: v })} />
      <div className="form-row">
        <div className="field"><label htmlFor="meta-page">Página de Facebook</label>
          <input id="meta-page" className="input" maxLength={120} defaultValue={c.page_name ?? ''} onBlur={(e) => e.target.value !== (c.page_name ?? '') && void save({ page_name: e.target.value.trim() || null })} /></div>
        <div className="field"><label htmlFor="meta-wa">Número WhatsApp</label>
          <input id="meta-wa" className="input num" inputMode="tel" maxLength={30} defaultValue={c.whatsapp_number ?? ''} onBlur={(e) => e.target.value !== (c.whatsapp_number ?? '') && void save({ whatsapp_number: e.target.value.trim() || null })} /></div>
      </div>
      <h3 className="section-title">Cómo conectar</h3>
      <ol className="steps">
        <li>En <strong>developers.facebook.com</strong> crea una app de tipo Empresa y agrega WhatsApp, Messenger e Instagram.</li>
        <li>En Webhooks pega esta URL y como token de verificación el valor de <span className="kbd">META_VERIFY_TOKEN</span>:
          <span className="copy-row"><code className="num">{WEBHOOK}</code>
            <button type="button" className="icon-btn" aria-label="Copiar URL del webhook" onClick={() => { void navigator.clipboard?.writeText(WEBHOOK); setCopied(true) }}>
              {copied ? <Check size={20} strokeWidth={1.75} aria-hidden /> : <Copy size={20} strokeWidth={1.75} aria-hidden />}
            </button></span></li>
        <li>Suscribe el campo <strong>messages</strong> en WhatsApp, en la Página y en Instagram.</li>
        <li>Guarda los secretos en Supabase (Edge Functions → Secrets): {SECRETS.map((s, i) => <span key={s}>{i ? ', ' : ''}<span className="kbd">{s}</span></span>)}.</li>
        <li>Marca arriba los canales que quedaron conectados.</li>
      </ol>
    </>
  )
}
