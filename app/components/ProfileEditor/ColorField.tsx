'use client'

import { useState } from 'react'
import { PROFILE_COLORS } from '../../lib/profile'
import f from '../Form/form.module.css'
import { normalizeHexColor } from './riderColor'
import s from './ColorField.module.css'

type Props = {
  id: string
  /** Always a lowercase #rrggbb. */
  value: string
  onChange: (value: string) => void
  error?: string
}

const COLOR_NAMES: Record<string, string> = {
  '#ff3b30': 'Red',
  '#f26522': 'Orange',
  '#f7901e': 'Amber',
  '#ffd60a': 'Yellow',
  '#75fa69': 'Lime',
  '#00ffaa': 'Mint',
  '#22d3ee': 'Cyan',
  '#3b82f6': 'Blue',
  '#8b5cf6': 'Violet',
  '#ea36af': 'RallyKat pink',
  '#ff7eb6': 'Bubblegum',
  '#ffffff': 'White',
}

// Preset swatches + native color wheel + hex box; submits a hidden `color`.
export default function ColorField({ id, value, onChange, error }: Props) {
  const [draft, setDraft] = useState(value)
  const [lastValue, setLastValue] = useState(value)
  const legendId = `${id}-legend`
  const hexId = `${id}-hex`
  const wheelId = `${id}-wheel`
  const errorId = `${id}-error`
  const isPreset = (PROFILE_COLORS as readonly string[]).includes(value)

  // Keep the hex box in sync when the value changes from a swatch or the wheel.
  if (value !== lastValue) {
    setLastValue(value)
    if (normalizeHexColor(draft) !== value) setDraft(value)
  }

  const draftInvalid = normalizeHexColor(draft) === null

  return (
    <fieldset className={`${f.fieldset} ${s.field}`} aria-describedby={error ? errorId : undefined}>
      <legend id={legendId} className={`${f.label} ${s.legend}`}>
        Color
      </legend>

      <div className={s.swatches} role="radiogroup" aria-labelledby={legendId}>
        {PROFILE_COLORS.map((color) => (
          <label key={color} className={s.swatch} title={COLOR_NAMES[color] ?? color}>
            <input
              type="radio"
              name="color_choice"
              value={color}
              className={s.radio}
              checked={value === color}
              onChange={() => onChange(color)}
            />
            <span className={s.chip} style={{ background: color }} aria-hidden="true" />
            <span className={f.srOnly}>{COLOR_NAMES[color] ?? color}</span>
          </label>
        ))}
      </div>

      <div className={s.custom}>
        <label className={`${s.wheel} ${!isPreset ? s.wheelActive : ''}`} htmlFor={wheelId}>
          <input
            id={wheelId}
            type="color"
            className={s.wheelInput}
            value={value}
            onChange={(e) => onChange(e.target.value.toLowerCase())}
          />
          <span className={s.wheelChip} style={{ background: value }} aria-hidden="true" />
          <span className={f.srOnly}>Custom color</span>
        </label>

        <div className={s.hex}>
          <label className={f.srOnly} htmlFor={hexId}>
            Hex color
          </label>
          <input
            id={hexId}
            className={`${f.input} ${s.hexInput}`}
            value={draft}
            onChange={(e) => {
              const next = e.target.value
              setDraft(next)
              // Only full 6-digit values while typing; "#abc" would jump the caret.
              if (/^#?[0-9a-f]{6}$/i.test(next.trim())) onChange(normalizeHexColor(next)!)
            }}
            onBlur={() => {
              const normalized = normalizeHexColor(draft)
              if (normalized && normalized !== value) onChange(normalized)
              setDraft(normalized ?? value)
            }}
            maxLength={7}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="#ea36af"
            aria-invalid={draftInvalid || Boolean(error) || undefined}
            aria-describedby={error ? errorId : undefined}
          />
        </div>
      </div>

      <input type="hidden" name="color" value={value} />
      {error && (
        <p id={errorId} className={f.error}>
          {error}
        </p>
      )}
    </fieldset>
  )
}
