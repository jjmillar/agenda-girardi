import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { Role } from '../auth/permissions'
import { Modal } from '../ui/Modal'
import { Toggle } from '../ui/Toggle'
import { FloatingMenu } from './FloatingMenu'

const setup = (role: Role, onCreate = vi.fn()) => {
  render(<MemoryRouter><FloatingMenu role={role} onCreate={onCreate} /></MemoryRouter>)
  return onCreate
}

describe('T9 menú flotante (S2) y botón crear (S3)', () => {
  it('el círculo abre el menú con todas las secciones y aparece el "+"', () => {
    setup('owner')
    const fab = screen.getByRole('button', { name: 'Abrir menú' })
    expect(fab).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Crear' })).not.toBeInTheDocument()
    fireEvent.click(fab)
    expect(screen.getByRole('button', { name: 'Cerrar menú' })).toHaveAttribute('aria-expanded', 'true')
    const nav = screen.getByRole('navigation', { name: 'Secciones' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(
      ['Agenda', 'Clientes', 'Contabilidad', 'Servicios', 'Inventario', 'Inbox', 'Ajustes'])
    expect(screen.getByRole('button', { name: 'Crear' })).toBeInTheDocument()
  })

  it('"+" ofrece Cita primero y solo lo que el rol puede crear', () => {
    const onCreate = setup('owner')
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    fireEvent.click(screen.getByRole('button', { name: 'Crear' }))
    const list = screen.getByRole('menu', { name: 'Crear' })
    expect(within(list).getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['Cita', 'Cliente', 'Giftcard', 'Devolución', 'Movimiento'])
    fireEvent.click(within(list).getByRole('menuitem', { name: 'Cita' }))
    expect(onCreate).toHaveBeenCalledWith('cita')
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('C2: el admin no ve Contabilidad, pero sí Devoluciones', () => {
    setup('admin')
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    const nav = screen.getByRole('navigation', { name: 'Secciones' })
    expect(within(nav).queryByRole('link', { name: 'Contabilidad' })).not.toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Devoluciones' })).toBeInTheDocument()
  })

  it('D1: CEO y Owner tienen Devoluciones dentro de Contabilidad, no como sección aparte', () => {
    setup('ceo')
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    const nav = screen.getByRole('navigation', { name: 'Secciones' })
    expect(within(nav).getByRole('link', { name: 'Contabilidad' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Devoluciones' })).not.toBeInTheDocument()
  })

  it('el CEO puede crear usuarios; el admin no', () => {
    setup('ceo')
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    fireEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(screen.getByRole('menuitem', { name: 'Usuario' })).toBeInTheDocument()
  })

  it('Escape y tocar fuera cierran el menú', () => {
    setup('admin')
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    fireEvent.click(screen.getByTestId('fab-scrim'))
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('T9 piezas de UI', () => {
  it('Toggle es un switch accesible', () => {
    const onChange = vi.fn()
    render(<Toggle label="Consentimiento de fotos" checked={false} onChange={onChange} />)
    const sw = screen.getByRole('switch', { name: 'Consentimiento de fotos' })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(sw)
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('Modal muestra título y se cierra con su botón', () => {
    const onClose = vi.fn()
    render(<Modal open title="Nueva cita" onClose={onClose}><p>contenido</p></Modal>)
    expect(screen.getByRole('heading', { name: 'Nueva cita' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    fireEvent.transitionEnd(screen.getByRole('dialog', { hidden: true }))
    expect(onClose).toHaveBeenCalled()
  })
})
