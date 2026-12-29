'use client'

import { useRef, useState } from 'react'
import { makeBikeLogo } from '../../lib/bikeLogo'
import { ImageResizeError } from '../../lib/imageResize'
import f from '../Form/form.module.css'
import s from './LogoField.module.css'

type Props = {
  id: string
  label: string
  /** A data: URL, or '' for none. Submitted as `bike_logo`. */
  value: string
  /** The color it goes on. */
  background: string
  onChange: (value: string) => void
  error?: string
}

/** Uploads a logo for the 3D bike. It's shrunk here and saved with the rest of the profile. */
export default function LogoField({ id, label, value, background, onChange, error }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const message = localError ?? error
  const name = label.toLowerCase()

  async function handleFile(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = ''
    if (!file || busy) return
    setBusy(true)
    setLocalError(null)
    setNotice('')
    try {
      onChange(await makeBikeLogo(file))
      setNotice('Added. Save your profile to keep it.')
    } catch (err) {
      setLocalError(err instanceof ImageResizeError ? err.message : 'That didn’t work. Try another image.')
    } finally {
      setBusy(false)
    }
  }

  function handleRemove() {
    onChange('')
    setLocalError(null)
    setNotice('Removed. Save your profile to apply.')
    buttonRef.current?.focus() // This button is about to go away.
  }

  return (
    <div className={`${f.fieldset} ${f.block}`}>
      <span className={f.label}>
        {label} <span className={f.optional}>(optional)</span>
      </span>
      <div className={s.row}>
        {value && (
          <span className={s.tube} style={{ background }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL */}
            <img className={s.logo} src={value} alt={`Current ${name}`} />
          </span>
        )}
        <div className={s.buttons}>
          <button
            ref={buttonRef}
            id={id}
            type="button"
            className={f.button}
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            aria-describedby={message ? `${id}-hint ${id}-error` : `${id}-hint`}
          >
            {busy ? 'Working…' : value ? 'Replace' : 'Upload'}
            <span className={f.srOnly}> {name}</span>
          </button>
          {value && (
            <button type="button" className={f.buttonGhost} onClick={handleRemove} disabled={busy}>
              Remove<span className={f.srOnly}> {name}</span>
            </button>
          )}
        </div>
      </div>
      <p id={`${id}-hint`} className={f.hint}>
        Short, wide logos work best. It gets shrunk to a few pixels tall, and a plain background is removed.
      </p>
      <p className={s.status} role="status">
        {notice}
      </p>
      {message && (
        <p id={`${id}-error`} className={f.error} role="alert">
          {message}
        </p>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        aria-label={`${label} file`}
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <input type="hidden" name="bike_logo" value={value} />
    </div>
  )
}
