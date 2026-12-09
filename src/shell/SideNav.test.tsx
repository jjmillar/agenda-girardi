import { fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { SideNav } from './SideNav'

describe('U8 barra lateral en escritorio', () => {
  it('muestra la marca y las secciones que el rol puede ver, con la actual marcada', () => {
    window.history.pushState({}, '', '/clientes')
    render(<SideNav role="owner" onCreate={vi.fn()} unread={3} />)
    const aside = screen.getByRole('complementary', { name: 'Menú' })
    expect(within(aside).getByText('Agenda Girardi')).toBeInTheDocument()
    const nav = within(aside).getByRole('navigation', { name: 'Secciones' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent?.replace(/\d+$/, ''))).toEqual(
      ['Agenda', 'Clientes', 'Contabilidad', 'Servicios', 'Inventario', 'Inbox', 'Ajustes'])
    expect(within(nav).getByRole('link', { name: 'Clientes' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByLabelText('3 sin leer')).toBeInTheDocument()
  })

  it('"Crear" despliega en el lugar solo lo que el rol puede crear y lo abre', () => {
    const onCreate = vi.fn()
    render(<SideNav role="admin" onCreate={onCreate} />)
    const btn = screen.getByRole('button', { name: 'Crear' })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(btn)
    const menu = screen.getByRole('menu', { name: 'Crear' })
    expect(within(menu).getAllByRole('menuitem')[0]).toHaveTextContent('Cita')
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Cita' }))
    expect(onCreate).toHaveBeenCalledWith('cita')
    expect(screen.queryByRole('menu', { name: 'Crear' })).not.toBeInTheDocument()
  })

  it('solo en escritorio: la barra se oculta bajo 1024px y el botón flotante desde 1024px', () => {
    const side = readFileSync('src/shell/sidenav.css', 'utf8')
    const fab = readFileSync('src/shell/floating-menu.css', 'utf8')
    expect(side).toMatch(/\.sidenav\s*\{[^}]*display:\s*none/)
    expect(side).toMatch(/@media \(min-width: 1024px\)[\s\S]*\.sidenav\s*\{[^}]*display:\s*(flex|grid)/)
    expect(fab).toMatch(/@media \(min-width: 1024px\)[\s\S]*\.fab[^{]*\{[^}]*display:\s*none/)
  })
})
