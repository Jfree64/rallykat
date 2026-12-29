import type { ReactNode } from 'react'
import s from './page.module.css'

type Props = {
  name: string
  label: string
  options: readonly { value: string; label: string; icon?: ReactNode }[]
  value: string
  onChange: (value: string) => void
  /** Sets the options in display type. */
  big?: boolean
  /** Puts the icons over the labels, where there's room. */
  tall?: boolean
}

/** Radio buttons in a row of cells, with the picked one filled in. */
export default function Segments({ name, label, options, value, onChange, big = false, tall = false }: Props) {
  return (
    <fieldset className={`${s.segments} ${big ? s.big : ''} ${tall ? s.tall : ''}`}>
      <legend className={s.label}>{label}</legend>
      <div className={s.segmentRow}>
        {options.map((option) => (
          <label key={option.value} className={s.segment}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className={s.face}>
              {option.icon}
              <span>{option.label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
