import { CheckCircle2, Download, Share, SquarePlus } from 'lucide-react'
import { useState } from 'react'
import { useInstall } from '../../pwa/install'

export function InstallSection() {
  const { platform, installed, canPrompt, prompt } = useInstall()
  const [done, setDone] = useState(false)

  if (installed || done) {
    return <p className="install-ok"><CheckCircle2 size={22} strokeWidth={1.75} aria-hidden />La app ya está instalada en este dispositivo.</p>
  }
  if (platform === 'ios') {
    return (
      <>
        <p>En iPhone se instala desde Safari:</p>
        <ol className="steps">
          <li>Abre <strong>agenda.esteticagirardi.com</strong> en <strong>Safari</strong>.</li>
          <li>Toca <span className="kbd"><Share size={18} strokeWidth={1.75} aria-hidden /> Compartir</span> en la barra de abajo.</li>
          <li>Elige <span className="kbd"><SquarePlus size={18} strokeWidth={1.75} aria-hidden /> Agregar a inicio</span> y luego <strong>Agregar</strong>.</li>
        </ol>
        <p className="small muted">Queda como un ícono más en tu pantalla y se abre a pantalla completa, sin la barra del navegador.</p>
      </>
    )
  }
  if (canPrompt) {
    return (
      <>
        <p>Instálala para abrirla con un toque, a pantalla completa, como cualquier app.</p>
        <button type="button" className="btn btn-primary" aria-label="Instalar Agenda Girardi" onClick={async () => setDone(await prompt())}>
          <Download size={20} strokeWidth={1.75} aria-hidden />Instalar
        </button>
      </>
    )
  }
  return platform === 'android' ? (
    <ol className="steps">
      <li>Abre la agenda en <strong>Chrome</strong>.</li>
      <li>Toca el menú <span className="kbd">⋮</span> arriba a la derecha.</li>
      <li>Elige <span className="kbd">Instalar app</span> o <span className="kbd">Agregar a la pantalla principal</span>.</li>
    </ol>
  ) : (
    <p>En el computador, usa el ícono de instalar en la barra de direcciones de Chrome o Edge. En el celular, abre esta página y vuelve a Ajustes.</p>
  )
}
