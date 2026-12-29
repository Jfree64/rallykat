import type { ReactNode } from 'react'
import f from '../Form/form.module.css'
import s from './OptionPicker.module.css'

type Props = {
  id: string
  name: string
  label: string
  options: readonly { value: string; label: string; icon?: ReactNode }[]
  value: string
  onChange: (value: string) => void
  optional?: boolean
  error?: string
  className?: string
}

/** Radio buttons drawn as boxes that fill in. */
export default function OptionPicker({
  id,
  name,
  label,
  options,
  value,
  onChange,
  optional = false,
  error,
  className,
}: Props) {
  const errorId = `${id}-error`

  return (
    <fieldset
      className={[f.fieldset, className].filter(Boolean).join(' ')}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className={f.label}>
        {label} {optional && <span className={f.optional}>(optional)</span>}
      </legend>
      <div className={s.grid}>
        {options.map((option) => (
          <label key={option.value || 'none'} className={s.card}>
            <input
              type="radio"
              name={name}
              value={option.value}
              className={s.radio}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className={s.face}>
              {option.icon}
              <span className={s.label}>{option.label}</span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className={f.error}>
          {error}
        </p>
      )}
    </fieldset>
  )
}
