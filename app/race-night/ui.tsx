'use client'

import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react'
import { riderColorVars } from '../components/ProfileEditor/riderColor'
import type { Heat, Night, Rider, RiderId } from '../lib/raceNight/types'
import s from './app.module.css'

export const displayName = (rider: Pick<Rider, 'name' | 'nickname'> | undefined) =>
  rider ? rider.nickname?.trim() || rider.name : 'Unknown rider'

export type Lookup = (id: RiderId) => Rider | undefined
export const lookup = (night: Night): Lookup => {
  const byId = new Map(night.riders.map((r) => [r.id, r]))
  return (id) => byId.get(id)
}

export const colorVars = (rider: Rider | undefined): CSSProperties => riderColorVars(rider?.color)

export function roundName(night: Night, level: number): string {
  return level === night.heats.at(-1)?.level ? 'Final' : `Round ${level}`
}

export function heatName(night: Night, heat: Heat): string {
  const inRound = night.heats.filter((h) => h.level === heat.level).length
  return inRound === 1 ? 'Final' : `Round ${heat.level}, heat ${heat.round}`
}

export function RiderName({ rider, full = false, note }: { rider: Rider | undefined; full?: boolean; note?: string }) {
  const name = displayName(rider)
  return (
    <span className={s.riderName}>
      <span className={s.emoji} aria-hidden="true">
        {rider?.emoji || '🚲'}
      </span>
      <span className={s.riderText}>
        <span className={s.riderMain}>{name}</span>
        {full && rider && rider.name !== name && <span className={s.riderSub}>{rider.name}</span>}
        {note && <span className={s.riderSub}>{note}</span>}
      </span>
    </span>
  )
}

/** A modal sheet. Escape, the backdrop and "Cancel" all leave without doing anything. */
export function Sheet({ title, onClose, children, closeLabel = 'Cancel' }: {
  title: string
  onClose: () => void
  children: ReactNode
  closeLabel?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    if (dialog && !dialog.open) dialog.showModal()
    // Sheets go away without being closed first, which would drop keyboard focus.
    return () => {
      dialog?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={s.sheet}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className={s.sheetBody}>
        <h2 id={id} className={s.sheetTitle} tabIndex={-1}>
          {title}
        </h2>
        {children}
        <button type="button" className={s.button} onClick={onClose}>
          {closeLabel}
        </button>
      </div>
    </dialog>
  )
}

/** Asks before anything that can't be undone with one tap. */
export function Confirm({ title, children, action, onConfirm, onClose }: {
  title: string
  children?: ReactNode
  action: string
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      {children}
      <button
        type="button"
        className={s.danger}
        onClick={() => {
          onClose()
          onConfirm()
        }}
      >
        {action}
      </button>
    </Sheet>
  )
}

export interface Choice {
  id: RiderId
  note?: string
}

/** Radio buttons the size of a thumb. */
export function RiderChoice({ legend, name, choices, value, onChange, rider }: {
  legend: string
  name: string
  choices: Choice[]
  value: RiderId | null
  onChange: (id: RiderId) => void
  rider: Lookup
}) {
  return (
    <fieldset className={s.choices}>
      <legend className={s.label}>{legend}</legend>
      {choices.map(({ id, note }) => (
        <label key={id} className={s.choice} style={colorVars(rider(id))}>
          <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} />
          <RiderName rider={rider(id)} />
          {note && <span className={s.choiceNote}>{note}</span>}
        </label>
      ))}
    </fieldset>
  )
}
