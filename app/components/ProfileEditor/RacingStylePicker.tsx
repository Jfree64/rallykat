'use client'

import { RACING_STYLES } from '../../lib/profile'
import f from '../Form/form.module.css'
import s from './RacingStylePicker.module.css'

type Props = {
  id: string
  value: string
  onChange: (value: string) => void
  error?: string
}

const OPTIONS = [
  { value: '', label: 'None' },
  ...RACING_STYLES,
]

export default function RacingStylePicker({ id, value, onChange, error }: Props) {
  const errorId = `${id}-error`

  return (
    <fieldset className={`${f.fieldset} ${s.picker}`} aria-describedby={error ? errorId : undefined}>
      <legend className={`${f.label} ${s.legend}`}>
        Racing style <span className={f.optional}>(optional)</span>
      </legend>
      <div className={s.grid}>
        {OPTIONS.map((style) => (
          <label key={style.value || 'none'} className={s.card}>
            <input
              type="radio"
              name="racing_style"
              value={style.value}
              className={s.radio}
              checked={value === style.value}
              onChange={() => onChange(style.value)}
            />
            <span className={s.face}>
              <span className={s.label}>{style.label}</span>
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
