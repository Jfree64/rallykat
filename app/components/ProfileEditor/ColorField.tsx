'use client'

import { useState, type CSSProperties } from 'react'
import { PROFILE_COLORS } from '../../lib/profile'
import f from '../Form/form.module.css'
import { normalizeHexColor } from './riderColor'
import s from './ColorField.module.css'

type Props = {
  id: string
  name?: string
  label?: string
  /** Preset swatches. */
  colors?: readonly string[]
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
  '#0f7a4f': 'Racing green',
  '#00ffaa': 'Mint',
  '#22d3ee': 'Cyan',
  '#3b82f6': 'Blue',
  '#8b5cf6': 'Violet',
  '#ea36af': 'RallyKat pink',
  '#ff7eb6': 'Bubblegum',
  '#c98a4b': 'Tan',
  '#c9ced6': 'Silver',
  '#ffffff': 'White',
  '#17181c': 'Black',
}

// Preset swatches + native color picker + hex box; submits a hidden `name`.
export default function ColorField({
  id,
  name = 'color',
  label = 'Color',
  colors = PROFILE_COLORS,
  value,
  onChange,
  error,
}: Props) {
  const [draft, setDraft] = useState(value)
  const [lastValue, setLastValue] = useState(value)
  const legendId = `${id}-legend`
  const hexId = `${id}-hex`
  const wheelId = `${id}-wheel`
  const errorId = `${id}-error`
  const isPreset = colors.includes(value)

  // Keep the hex box in sync when the value changes from a swatch or the wheel.
  if (value !== lastValue) {
    setLastValue(value)
    if (normalizeHexColor(draft) !== value) setDraft(value)
  }

  const draftInvalid = normalizeHexColor(draft) === null

  return (
    <fieldset className={`${f.fieldset} ${f.block}`} aria-describedby={error ? errorId : undefined}>
      <legend id={legendId} className={f.label}>
        {label}
      </legend>

      <div
        className={s.swatches}
        style={{ '--count': colors.length } as CSSProperties}
        role="radiogroup"
        aria-labelledby={legendId}
      >
        {colors.map((color) => (
          <label key={color} className={s.swatch} title={COLOR_NAMES[color] ?? color}>
            <input
              type="radio"
              name={`${name}_choice`}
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
        <label className={isPreset ? s.wheel : `${s.wheel} ${s.wheelActive}`} htmlFor={wheelId}>
          <input
            id={wheelId}
            type="color"
            className={s.wheelInput}
            value={value}
            onChange={(e) => onChange(e.target.value.toLowerCase())}
          />
          <span className={s.wheelChip} style={{ background: value }} aria-hidden="true" />
          Custom color
        </label>

        <div>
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

      <input type="hidden" name={name} value={value} />
      {error && (
        <p id={errorId} className={f.error}>
          {error}
        </p>
      )}
    </fieldset>
  )
}
