import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Page } from './Page'

describe('T19 marca en cada sección', () => {
  it('muestra arriba el logo de Girardi Clínica y "Agenda Girardi", antes del título', () => {
    render(<Page title="Hoy" />)
    const brand = screen.getByText('Agenda Girardi').closest('.page__brand') as HTMLElement
    expect(brand).toBeInTheDocument()
    const logo = brand.querySelector('img') as HTMLImageElement
    expect(logo.getAttribute('src')).toBe('/logo.svg')
    expect(logo.getAttribute('alt')).toBe('')
    expect(brand.firstElementChild).toBe(logo)
    const title = screen.getByRole('heading', { level: 1, name: 'Hoy' })
    expect(brand.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
