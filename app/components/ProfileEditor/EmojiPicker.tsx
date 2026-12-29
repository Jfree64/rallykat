'use client'

import { useState, type KeyboardEvent } from 'react'
import { PROFILE_EMOJIS, isSingleEmoji } from '../../lib/profile'
import f from '../Form/form.module.css'
import s from './EmojiPicker.module.css'

type Props = {
  id: string
  value: string
  onChange: (value: string) => void
  error?: string
  className?: string
}

const PRESETS: readonly string[] = PROFILE_EMOJIS

// isSingleEmoji needs Intl.Segmenter; on browsers without it, accept short
// input and leave the final say to the server.
function looksLikeEmoji(value: string) {
  try {
    return isSingleEmoji(value)
  } catch {
    return value.length <= 16 && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(value)
  }
}

// Radio grid of curated emojis plus a free-form "any emoji" input.
// Submits a single hidden `emoji` field.
export default function EmojiPicker({ id, value, onChange, error, className }: Props) {
  const isPreset = PRESETS.includes(value)
  const [custom, setCustom] = useState(isPreset ? '' : value)
  const [customError, setCustomError] = useState<string | null>(null)
  const legendId = `${id}-legend`
  const customId = `${id}-custom`
  const errorId = `${id}-error`
  const message = customError ?? error

  function select(next: string) {
    setCustom('')
    setCustomError(null)
    onChange(next)
  }

  function handleCustom(raw: string) {
    setCustom(raw)
    const next = raw.trim()
    if (!next) {
      setCustomError(null)
      // Clearing the box clears a custom pick (a preset pick stays).
      if (!PRESETS.includes(value)) onChange('')
      return
    }
    if (looksLikeEmoji(next)) {
      setCustomError(null)
      onChange(next)
    } else {
      setCustomError('Enter just one emoji.')
    }
  }

  // Native radios only move linearly; add up/down by grid row.
  function handleGridKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    const radios = Array.from(e.currentTarget.querySelectorAll<HTMLInputElement>('input[type="radio"]'))
    const current = radios.indexOf(document.activeElement as HTMLInputElement)
    if (current === -1 || radios.length < 2) return
    const boxes = radios.map((radio) => radio.getBoundingClientRect())
    const rows = [...new Set(boxes.map((box) => box.top))]
    const row = rows[rows.indexOf(boxes[current].top) + (e.key === 'ArrowDown' ? 1 : -1)]
    // "None" is wider than the rest, so go by position rather than by counting.
    const middle = (radio: HTMLInputElement) => {
      const box = boxes[radios.indexOf(radio)]
      return box.left + box.width / 2
    }
    const distance = (radio: HTMLInputElement) => Math.abs(middle(radio) - middle(radios[current]))
    const target = radios
      .filter((_, i) => boxes[i].top === row)
      .sort((a, b) => distance(a) - distance(b))[0]
    e.preventDefault()
    if (target) {
      target.focus()
      target.click()
    }
  }

  return (
    <fieldset className={[f.fieldset, f.block, className].filter(Boolean).join(' ')} aria-describedby={message ? errorId : undefined}>
      <legend id={legendId} className={f.label}>
        Emoji <span className={f.optional}>(optional)</span>
      </legend>

      <div className={s.grid} role="radiogroup" aria-labelledby={legendId} onKeyDown={handleGridKey}>
        <label className={`${s.option} ${s.noneOption}`}>
          <input
            type="radio"
            name="emoji_choice"
            value=""
            className={s.radio}
            checked={value === ''}
            onChange={() => select('')}
          />
          <span className={`${s.face} ${s.none}`}>None</span>
        </label>
        {PRESETS.map((emoji) => (
          <label key={emoji} className={s.option}>
            <input
              type="radio"
              name="emoji_choice"
              value={emoji}
              className={s.radio}
              checked={value === emoji}
              onChange={() => select(emoji)}
            />
            <span className={s.face}>{emoji}</span>
          </label>
        ))}
      </div>

      <div className={s.customRow}>
        <label className={f.label} htmlFor={customId}>
          Other emoji
        </label>
        <input
          id={customId}
          className={`${f.input} ${s.customInput}`}
          value={custom}
          onChange={(e) => handleCustom(e.target.value)}
          maxLength={16}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={Boolean(message) || undefined}
          aria-describedby={message ? errorId : undefined}
        />
      </div>

      <input type="hidden" name="emoji" value={value} />
      {message && (
        <p id={errorId} className={f.error}>
          {message}
        </p>
      )}
    </fieldset>
  )
}
