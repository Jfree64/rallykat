'use client'

import { CHAINRING_TEETH, COG_TEETH, describeGear } from '../../lib/bike'
import type { ProfileFormErrors } from '../../lib/profile'
import f from '../Form/form.module.css'
import s from './GearField.module.css'

type Field = 'gear_chainring' | 'gear_cog'

type Props = {
  id: string
  values: Record<Field, string>
  onChange: (field: Field, value: string) => void
  errors: ProfileFormErrors
}

const INPUTS = [
  { field: 'gear_chainring', label: 'Chainring', placeholder: '49', ...CHAINRING_TEETH },
  { field: 'gear_cog', label: 'Cog', placeholder: '17', ...COG_TEETH },
] as const

/** Chainring and cog teeth, with the ratio worked out. */
export default function GearField({ id, values, onChange, errors }: Props) {
  const gear = describeGear(values.gear_chainring, values.gear_cog)
  const hintId = `${id}-gear-hint`
  const failed = INPUTS.filter(({ field }) => errors[field])

  return (
    <fieldset className={`${f.fieldset} ${f.block}`}>
      <legend className={f.label}>
        Gear ratio <span className={f.optional}>(optional)</span>
      </legend>
      <div className={s.row}>
        {INPUTS.map(({ field, label, placeholder }) => (
          <div key={field} className={`${f.field} ${f.cell}`}>
            <label className={f.label} htmlFor={`${id}-${field}`}>
              {label}
            </label>
            <input
              id={`${id}-${field}`}
              name={field}
              className={`${f.input} ${s.input}`}
              value={values[field]}
              onChange={(e) => onChange(field, e.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              maxLength={2}
              autoComplete="off"
              placeholder={placeholder}
              aria-invalid={Boolean(errors[field]) || undefined}
              aria-describedby={errors[field] ? `${hintId} ${id}-${field}-error` : hintId}
            />
          </div>
        ))}
        <p className={gear ? `${s.result} ${s.known}` : s.result} aria-live="polite">
          {gear && (
            <>
              <span className={f.srOnly}>Ratio: </span>
              {gear.ratio}
            </>
          )}
        </p>
      </div>
      <p id={hintId} className={f.hint}>
        Count the teeth on the gear you race.
      </p>
      {failed.map(({ field }) => (
        <p key={field} id={`${id}-${field}-error`} className={f.error}>
          {errors[field]}
        </p>
      ))}
    </fieldset>
  )
}
