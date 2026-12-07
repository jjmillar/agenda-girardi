'use client'
import { RotateCcw } from 'lucide-react'
import { Page } from '../../src/shell/Page'

/** Si una pantalla falla, se ve con el diseño de la app (la de Next usa estilos inline que la CSP bloquea). */
export default function ErrorScreen({ reset }: { error: Error; reset: () => void }) {
  return (
    <Page title="Algo salió mal" sub="No pudimos mostrar esta pantalla. Tus datos no se perdieron.">
      <div className="empty">
        <p>Vuelve a intentarlo; si sigue pasando, recarga la app.</p>
        <button type="button" className="btn btn-primary" onClick={reset}><RotateCcw size={20} strokeWidth={1.75} aria-hidden />Reintentar</button>
      </div>
    </Page>
  )
}
