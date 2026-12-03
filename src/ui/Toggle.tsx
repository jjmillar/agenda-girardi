import './toggle.css'

interface Props {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  hint?: string
  disabled?: boolean
}

/** On/off siempre como switch (regla del usuario: nunca checkboxes). */
export function Toggle({ label, checked, onChange, hint, disabled }: Props) {
  return (
    <label className="toggle">
      <span className="toggle__text">
        {label}
        {hint && <small className="muted">{hint}</small>}
      </span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
        className="toggle__switch" onClick={() => onChange(!checked)}>
        <span className="toggle__thumb" />
      </button>
    </label>
  )
}
