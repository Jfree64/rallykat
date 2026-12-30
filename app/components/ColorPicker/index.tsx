'use client'

import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { parseColor } from '../CourseMap/course'
import f from '../Form/form.module.css'
import s from './index.module.css'

const COLORS = [
  { value: 'red', label: 'Red' },
  { value: '#FF7A00', label: 'Orange' },
  { value: 'yellow', label: 'Yellow' },
  { value: 'green', label: 'Green' },
  { value: 'blue', label: 'Blue' },
  { value: '#00FFAA', label: 'Cyan' },
  { value: 'magenta', label: 'Magenta' },
  { value: 'purple', label: 'Purple' },
  { value: '#FFFFFF', label: 'White' },
  { value: '#000000', label: 'Black' },
]

type Props = {
  label: string
  /** The color in use. */
  color: string
  /** What's typed, which isn't always a color yet. */
  value: string
  onChange: (value: string) => void
  inputClassName?: string
  placeholder?: string
}

/** A field for typing any CSS color, with a swatch that opens a list of common ones. */
export default function ColorPicker({ label, color, value, onChange, inputClassName, placeholder }: Props) {
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const swatchRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const listId = `${id}-list`
  const current = open ? parseColor(color) : null

  useEffect(() => {
    if (!open) return
    listRef.current?.scrollIntoView({ block: 'nearest' })
    const onPointerDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const pick = (picked: string) => {
    onChange(picked)
    setOpen(false)
    swatchRef.current?.focus() // The field would bring up a phone's keyboard.
  }

  const onBlur = (e: FocusEvent) => {
    // Nothing is focused next when Safari clicks a button, even one in the list.
    if (e.relatedTarget && !boxRef.current?.contains(e.relatedTarget)) setOpen(false)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const focused = document.activeElement as HTMLElement | null
    if (e.key === 'Escape' && open) {
      if (listRef.current?.contains(focused)) inputRef.current?.focus()
      setOpen(false)
    } else if (e.key === 'ArrowDown' && !open) {
      e.preventDefault()
      setOpen(true)
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && open) {
      e.preventDefault()
      const stops: (HTMLElement | null)[] = [inputRef.current, ...(listRef.current?.querySelectorAll('button') ?? [])]
      const at = Math.max(stops.indexOf(focused), 0)
      stops[at + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
    }
  }

  return (
    <div ref={boxRef} className={s.picker} onBlur={onBlur} onKeyDown={onKeyDown}>
      <button
        ref={swatchRef}
        type="button"
        className={s.toggle}
        aria-label={`${label} options`}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen(!open)}
      >
        <span className={s.swatch} style={{ background: color }} />
      </button>
      <div className={s.text}>
        <label className={f.label} htmlFor={id}>{label}</label>
        <input
          ref={inputRef}
          id={id}
          className={inputClassName}
          type="text"
          placeholder={placeholder}
          value={value}
          onClick={() => setOpen(true)}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {open && (
        <div ref={listRef} id={listId} className={s.list} role="group" aria-label={`${label} options`}>
          {COLORS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={s.option}
              aria-pressed={parseColor(option.value) === current}
              onClick={() => pick(option.value)}
            >
              <span className={s.swatch} style={{ background: option.value }} />
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
