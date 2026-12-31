'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import s from './index.module.css'
import { useIsOwner } from './useIsOwner'

type Props = {
  /** Account id, or null for players without an account. */
  profileId: string | null
  name: string
  path: string
  /** Their rider card, which is what Share opens. Players without an account share a link instead. */
  cardPath: string | null
}

export default function ProfileActions({ profileId, name, path, cardPath }: Props) {
  const isOwner = useIsOwner(profileId)
  const [message, setMessage] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const announce = (text: string) => {
    clearTimeout(timer.current)
    setMessage(text)
    timer.current = setTimeout(() => setMessage(''), 3000)
  }

  const share = async () => {
    const url = new URL(path, window.location.origin).href
    if (navigator.share) {
      try {
        await navigator.share({ title: `${name} · RallyKat`, url })
        return
      } catch (error) {
        // Closing the share sheet isn't a failure; anything else falls back to copying.
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      announce('Link copied')
    } catch {
      announce('Couldn’t copy the link')
    }
  }

  return (
    <div className={s.actions}>
      {isOwner && (
        <Link href="/account" prefetch={false} className={s.button}>
          Edit profile
        </Link>
      )}
      {cardPath ? (
        <Link href={cardPath} prefetch={false} className={s.button}>
          Share
        </Link>
      ) : (
        <button type="button" className={s.button} onClick={share}>
          Share
        </button>
      )}
      <span className={s.toast} role="status">
        {message}
      </span>
    </div>
  )
}
