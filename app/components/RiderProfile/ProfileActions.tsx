'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { isSupabaseConfigured } from '../../lib/supabase/config'
import s from './index.module.css'

// Same check as the nav: no session cookie means signed out, and supabase-js never loads.
const AUTH_COOKIE = /(?:^|;\s*)sb-[^=]+-auth-token(?:\.\d+)?=/

// Runs in the browser because the page is cached and shared by everyone. It only decides
// whether to show a link; /account does the real check.
function useIsOwner(profileId: string | null): boolean {
  const [isOwner, setIsOwner] = useState(false)

  useEffect(() => {
    setIsOwner(false)
    if (!profileId || !isSupabaseConfigured || !AUTH_COOKIE.test(document.cookie)) return
    let cancelled = false
    import('../../lib/supabase/client')
      .then(({ createClient }) => createClient()?.auth.getSession())
      .then((result) => {
        if (!cancelled) setIsOwner(result?.data.session?.user.id === profileId)
      })
      .catch(() => {}) // Offline or an unreadable session: just no edit link.
    return () => {
      cancelled = true
    }
  }, [profileId])

  return isOwner
}

type Props = {
  /** Account id, or null for players without an account. */
  profileId: string | null
  name: string
  path: string
}

export default function ProfileActions({ profileId, name, path }: Props) {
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
      <button type="button" className={`${s.button} ${s.share}`} onClick={share}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V20h14v-7.5" />
        </svg>
        <span className={s.shareLabel}>Share</span>
      </button>
      <span className={s.toast} role="status">
        {message}
      </span>
    </div>
  )
}
