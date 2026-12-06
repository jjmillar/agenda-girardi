import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PeriodSedeBar } from './PeriodSedeBar'

const SEDES = [
  { id: 's1', name: 'Santiago' },
  { id: 's2', name: 'Providencia' },
]

describe('PeriodSedeBar (S1, S2, S3)', () => {
  it('S1: renderiza una sola barra con flechas, fecha, separador y sede', () => {
    const onChange = vi.fn()
    const onStep = vi.fn()
    const onSede = vi.fn()

    render(
      <PeriodSedeBar
        kind="day"
        value="2026-12-06"
        onChange={onChange}
        onStep={onStep}
        sede=""
        sedes={SEDES}
        onSede={onSede}
        sedeId="agenda-sede"
      />
    )

    const bar = document.querySelector('.psbar')
    expect(bar).toBeInTheDocument()

    // S2: Nombres accesibles requeridos
    expect(screen.getByRole('button', { name: 'Día anterior' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Día siguiente' })).toBeInTheDocument()
    expect(screen.getByLabelText('Elegir día')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Sede' })).toBeInTheDocument()
  })

  it('S2: muestra fecha corta en modo día ("Dom 6 dic") y mes ("Dic 2026")', () => {
    const { rerender } = render(
      <PeriodSedeBar
        kind="day"
        value="2026-12-06"
        onChange={vi.fn()}
        onStep={vi.fn()}
        sede=""
        sedes={SEDES}
        onSede={vi.fn()}
        sedeId="agenda-sede"
      />
    )
    // "Dom 6 dic" (case insensitive o formato es-CL)
    const dateSpan = document.querySelector('.psbar__date')
    expect(dateSpan).toHaveTextContent(/dom.*6.*dic/i)

    rerender(
      <PeriodSedeBar
        kind="month"
        value="2026-12"
        onChange={vi.fn()}
        onStep={vi.fn()}
        sede=""
        sedes={SEDES}
        onSede={vi.fn()}
        sedeId="books-sede"
      />
    )
    expect(screen.getByRole('button', { name: 'Mes anterior' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeInTheDocument()
    expect(screen.getByLabelText('Elegir mes')).toBeInTheDocument()
    expect(dateSpan).toHaveTextContent(/dic.*2026/i)
  })

  it('S2: flechas llaman a onStep(-1) y onStep(1)', () => {
    const onStep = vi.fn()
    render(
      <PeriodSedeBar
        kind="day"
        value="2026-12-06"
        onChange={vi.fn()}
        onStep={onStep}
        sede=""
        sedes={SEDES}
        onSede={vi.fn()}
        sedeId="agenda-sede"
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Día anterior' }))
    expect(onStep).toHaveBeenCalledWith(-1)

    fireEvent.click(screen.getByRole('button', { name: 'Día siguiente' }))
    expect(onStep).toHaveBeenCalledWith(1)
  })

  it('S2/S3: cambiar la fecha y la sede llama a onChange y onSede', () => {
    const onChange = vi.fn()
    const onSede = vi.fn()
    render(
      <PeriodSedeBar
        kind="day"
        value="2026-12-06"
        onChange={onChange}
        onStep={vi.fn()}
        sede=""
        sedes={SEDES}
        onSede={onSede}
        sedeId="agenda-sede"
      />
    )

    fireEvent.change(screen.getByLabelText('Elegir día'), { target: { value: '2026-12-07' } })
    expect(onChange).toHaveBeenCalledWith('2026-12-07')

    fireEvent.change(screen.getByRole('combobox', { name: 'Sede' }), { target: { value: 's1' } })
    expect(onSede).toHaveBeenCalledWith('s1')
  })
})
