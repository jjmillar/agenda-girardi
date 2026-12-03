import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import './modal.css'

interface Props {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** Enlace secundario al final ("Para más información, ver … →"). */
  more?: ReactNode
  /** Más ancho en escritorio (fichas). */
  wide?: boolean
}

/** Pop-up estándar: hoja inferior en el celular, centrado en escritorio. Entra con el motion único y sale con fade. */
export function Modal({ open, title, onClose, children, footer, more, wide }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    const d = ref.current
    if (!d || !open || d.open) return
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '')
  }, [open])

  const finish = () => {
    const d = ref.current
    if (!d || !closing) return
    if (typeof d.close === 'function') d.close()
    else d.removeAttribute('open')
    setClosing(false)
    onClose()
  }

  useEffect(() => {
    if (!closing) return
    const t = setTimeout(finish, 400) // por si transitionend no llega (pestaña oculta, sin transición)
    return () => clearTimeout(t)
  })

  if (!open && !closing) return null

  return (
    <dialog
      ref={ref}
      className={wide ? 'modal modal--wide' : 'modal'}
      data-closing={closing || undefined}
      aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); setClosing(true) }}
      onClick={(e) => { if (e.target === e.currentTarget) setClosing(true) }}
      onTransitionEnd={(e) => { if (e.target === e.currentTarget) finish() }}
    >
      <div className="modal__sheet" tabIndex={-1} autoFocus>
        <header className="modal__head">
          <h2 id={id} className="modal__title">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Cerrar" onClick={() => setClosing(true)}>
            <X size={22} strokeWidth={1.75} aria-hidden />
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__foot">{footer}</footer>}
        {more && <p className="modal__more">{more}</p>}
      </div>
    </dialog>
  )
}
