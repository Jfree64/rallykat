'use client'

import { useEffect, useRef, useState, type DragEvent } from 'react'
import { ImageResizeError, resizeImage, type ResizeOptions } from '../../lib/imageResize'
import { PROFILE_IMAGES_BUCKET, profileImagePath, type ProfileImageKind } from '../../lib/profile'
import { createClient } from '../../lib/supabase/client'
import f from '../Form/form.module.css'
import s from './ImageUpload.module.css'

export type ImageKind = ProfileImageKind

type Props = {
  id: string
  kind: ImageKind
  label: string
  hint?: string
  userId: string
  /** Current object path ('' for none); submitted as `<kind>_path`. */
  value: string
  /** Display URL for `value` (public URL, or a local blob: URL right after upload). */
  src: string | null
  /** Path saved on the profile. Never deleted from here; the server cleans it up on save. */
  savedPath: string | null
  onChange: (path: string, src: string | null) => void
  /** Reports uploads in flight so the form can hold off submitting. */
  onBusyChange?: (busy: boolean) => void
  /** Locks the control, e.g. while the profile is saving. */
  disabled?: boolean
  error?: string
  className?: string
}

type Status = 'idle' | 'processing' | 'uploading'

const RESIZE: Record<ImageKind, ResizeOptions> = {
  avatar: { mode: 'cover', size: 512 },
  bike: { mode: 'contain', maxEdge: 1600 },
}

const UPLOAD_TIMEOUT_MS = 45_000

// Settles with `promise`, or rejects as soon as `signal` aborts.
function unlessAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Error('Aborted'))
    signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true })
    promise.then(resolve, reject)
  })
}

export default function ImageUpload({
  id,
  kind,
  label,
  hint,
  userId,
  value,
  src,
  savedPath,
  onChange,
  onBusyChange,
  disabled = false,
  error,
  className,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const refocusRef = useRef(false)
  const objectUrls = useRef<Set<string>>(new Set())
  const [status, setStatus] = useState<Status>('idle')
  const [localError, setLocalError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [dragging, setDragging] = useState(false)

  const busy = status !== 'idle'
  const locked = busy || disabled
  const message = localError ?? error
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const statusId = `${id}-status`

  useEffect(() => {
    onBusyChange?.(busy)
    // Cancel unmounts itself; put focus back on the main button.
    if (!busy && refocusRef.current) {
      refocusRef.current = false
      buttonRef.current?.focus()
    }
  }, [busy, onBusyChange])

  // Revoke any preview blob: URLs we created.
  useEffect(() => {
    const urls = objectUrls.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  // Best-effort cleanup of an upload that never made it onto the profile.
  function discardUnsaved(path: string) {
    if (!path || path === savedPath) return
    createClient()
      ?.storage.from(PROFILE_IMAGES_BUCKET)
      .remove([path])
      .catch(() => {})
  }

  async function handleFile(file: File | undefined) {
    if (!file || locked) {
      if (inputRef.current) inputRef.current.value = ''
      return
    }
    setLocalError(null)
    setNotice('')

    const supabase = createClient()
    if (!supabase) {
      setLocalError('Uploads aren’t available right now.')
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    let timedOut = false
    let timer: ReturnType<typeof setTimeout> | undefined

    try {
      setStatus('processing')
      const image = await unlessAborted(resizeImage(file, RESIZE[kind]), controller.signal)

      setStatus('uploading')
      const path = profileImagePath(userId, kind, image.ext)
      const upload = supabase.storage
        .from(PROFILE_IMAGES_BUCKET)
        .upload(path, image.blob, { contentType: image.type, cacheControl: '31536000', upsert: false })
      // storage-js can't abort an upload, so stop waiting and delete it if it lands later.
      controller.signal.addEventListener('abort', () => {
        upload
          .then(({ error }) => {
            if (!error) discardUnsaved(path)
          })
          .catch(() => {})
      })
      timer = setTimeout(() => {
        timedOut = true
        controller.abort()
      }, UPLOAD_TIMEOUT_MS)
      const { error: uploadError } = await unlessAborted(upload, controller.signal)
      if (uploadError) throw uploadError

      const url = URL.createObjectURL(image.blob)
      objectUrls.current.add(url)
      discardUnsaved(value)
      onChange(path, url)
      setNotice('Uploaded. Save your profile to keep it.')
    } catch (err) {
      if (controller.signal.aborted) {
        if (timedOut) setLocalError('Upload stopped. Try again.')
      } else {
        setLocalError(
          err instanceof ImageResizeError
            ? err.message
            : 'Upload failed. Check your connection and try again.',
        )
      }
    } finally {
      clearTimeout(timer)
      if (abortRef.current === controller) abortRef.current = null
      setStatus('idle')
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function handleCancel() {
    refocusRef.current = true
    abortRef.current?.abort()
  }

  function handleRemove() {
    if (locked) return
    discardUnsaved(value)
    onChange('', null)
    setLocalError(null)
    setNotice('Removed. Save your profile to apply.')
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    handleFile(e.dataTransfer.files?.[0])
  }

  const unsaved = (value || null) !== savedPath
  const statusText =
    status === 'processing' ? 'Resizing…' : status === 'uploading' ? 'Uploading…' : unsaved ? notice : ''

  return (
    <div className={[f.fieldset, f.block, s[kind], className].filter(Boolean).join(' ')}>
      <span className={f.label} id={`${id}-label`}>
        {label} <span className={f.optional}>(optional)</span>
      </span>

      <div className={s.body}>
        <div
          className={`${s.drop} ${dragging ? s.dragging : ''} ${busy ? s.busy : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            if (!locked) setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- already resized on upload
            <img className={s.thumb} src={src} alt={`Current ${label.toLowerCase()}`} />
          ) : (
            // How a layout marks where a picture goes.
            <svg className={s.empty} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 0L100 100M100 0L0 100" />
            </svg>
          )}
          {busy && <span className={`${f.checker} ${s.working}`} aria-hidden="true" />}
        </div>

        <div className={s.controls}>
          <div className={s.buttons}>
            <button
              ref={buttonRef}
              id={id}
              type="button"
              className={f.button}
              onClick={() => inputRef.current?.click()}
              disabled={locked}
              aria-describedby={[hint && hintId, message && errorId].filter(Boolean).join(' ') || undefined}
            >
              {busy ? 'Working…' : value ? 'Replace' : 'Upload photo'}
              <span className={f.srOnly}> {label.toLowerCase()}</span>
            </button>
            {busy ? (
              <button type="button" className={f.buttonGhost} onClick={handleCancel}>
                Cancel<span className={f.srOnly}> {label.toLowerCase()} upload</span>
              </button>
            ) : (
              value && (
                <button type="button" className={f.buttonGhost} onClick={handleRemove} disabled={disabled}>
                  Remove<span className={f.srOnly}> {label.toLowerCase()}</span>
                </button>
              )
            )}
          </div>
          {hint && (
            <p id={hintId} className={f.hint}>
              {hint}
            </p>
          )}
          <p id={statusId} className={s.status} role="status">
            {statusText}
          </p>
          {message && (
            <p id={errorId} className={f.error} role="alert">
              {message}
            </p>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className={s.fileInput}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <input type="hidden" name={`${kind}_path`} value={value} />
    </div>
  )
}
