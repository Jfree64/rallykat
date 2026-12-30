'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Profile } from '../../lib/profile'
import { PROFILE_UPDATED_EVENT, profileImageUrl } from '../../lib/profileImage'
import { isSupabaseConfigured } from '../../lib/supabase/config'
import AccountMenu from './AccountMenu'
import s from './index.module.css'

type NavProfile = Pick<Profile, 'username' | 'display_name' | 'emoji' | 'color' | 'avatar_path'>

export type AccountState =
  | { status: 'pending' }
  | { status: 'disabled' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; profile: NavProfile | null; avatarUrl: string | null }

export { PROFILE_UPDATED_EVENT }

// @supabase/ssr keeps the session in `sb-<ref>-auth-token` (chunked as `.0`, `.1`, …).
const AUTH_COOKIE = /(?:^|;\s*)sb-[^=]+-auth-token(?:\.\d+)?=/
const NAV_PROFILE_COLUMNS = 'username, display_name, emoji, color, avatar_path'

const PENDING: AccountState = { status: 'pending' }
const DISABLED: AccountState = { status: 'disabled' }
const SIGNED_OUT: AccountState = { status: 'signedOut' }

type AuthDeps = {
  supabase: SupabaseClient
}

let authDeps: Promise<AuthDeps | null> | null = null

// supabase-js is only downloaded for visitors with a session cookie.
function loadAuthDeps(): Promise<AuthDeps | null> {
  if (!authDeps) {
    authDeps = import('../../lib/supabase/client').then(
      (client) => {
        const supabase = client.createClient()
        return supabase ? { supabase } : null
      },
      () => {
        authDeps = null // Chunk failed to load (e.g. offline); try again next navigation.
        return null
      },
    )
  }
  return authDeps
}

function isAccountPath(path: string | null) {
  return path === '/account' || Boolean(path?.startsWith('/account/'))
}

// Resolves the visitor's account state for the nav. Re-checks on every navigation
// so server-side sign-in/sign-out (cookie changes) are picked up.
export function useAccount(): AccountState {
  const pathname = usePathname()
  const [state, setState] = useState<AccountState>(isSupabaseConfigured ? PENDING : DISABLED)
  const depsRef = useRef<AuthDeps | null>(null)
  const subscriptionRef = useRef<{ unsubscribe: () => void } | null>(null)
  const userIdRef = useRef<string | null>(null)
  const requestRef = useRef(0)
  const prevPathRef = useRef<string | null>(null)

  const showSignedOut = useCallback(() => {
    userIdRef.current = null
    requestRef.current++
    setState(SIGNED_OUT)
  }, [])

  const showUser = useCallback(
    async (deps: AuthDeps, userId: string | null, refetch = false) => {
      if (!userId) return showSignedOut()
      if (userId === userIdRef.current && !refetch) return

      const isNewUser = userId !== userIdRef.current
      userIdRef.current = userId
      const request = ++requestRef.current
      if (isNewUser) setState(PENDING)

      let profile: NavProfile | null = null
      let failed = false
      try {
        const { data, error } = await deps.supabase
          .from('profiles')
          .select(NAV_PROFILE_COLUMNS)
          .eq('id', userId)
          .maybeSingle()
        failed = Boolean(error)
        profile = (data as NavProfile | null) ?? null
      } catch {
        failed = true
      }
      if (request !== requestRef.current) return

      setState((prev) =>
        // Keep what we have if a refresh fails.
        failed && !isNewUser && prev.status === 'signedIn'
          ? prev
          : { status: 'signedIn', profile, avatarUrl: profileImageUrl(profile?.avatar_path) },
      )
    },
    [showSignedOut],
  )

  useEffect(() => {
    const prevPath = prevPathRef.current
    prevPathRef.current = pathname

    if (!isSupabaseConfigured) return
    // No session cookie means signed out, and supabase-js never loads.
    if (!AUTH_COOKIE.test(document.cookie)) {
      showSignedOut()
      return
    }

    let cancelled = false
    loadAuthDeps().then(async (deps) => {
      if (cancelled) return
      if (!deps) {
        // Still link to /account; middleware sends stale sessions to /login.
        setState((prev) =>
          prev.status === 'signedIn' ? prev : { status: 'signedIn', profile: null, avatarUrl: null },
        )
        return
      }

      if (!subscriptionRef.current) {
        depsRef.current = deps
        const { data } = deps.supabase.auth.onAuthStateChange((event, session) => {
          // Defer: calling Supabase inside this callback can deadlock the auth client.
          setTimeout(() => void showUser(deps, session?.user.id ?? null, event === 'USER_UPDATED'), 0)
        })
        subscriptionRef.current = data.subscription
      }

      let userId: string | null = null
      try {
        const { data } = await deps.supabase.auth.getSession()
        userId = data.session?.user.id ?? null
      } catch {
        // Treat an unreadable session as signed out.
      }
      if (cancelled) return
      // Profiles are edited under /account, so refresh on the way in or out.
      void showUser(deps, userId, isAccountPath(pathname) || isAccountPath(prevPath))
    })

    return () => {
      cancelled = true
    }
  }, [pathname, showSignedOut, showUser])

  useEffect(() => {
    const onProfileUpdated = () => {
      const deps = depsRef.current
      const userId = userIdRef.current
      if (deps && userId) void showUser(deps, userId, true)
    }
    window.addEventListener(PROFILE_UPDATED_EVENT, onProfileUpdated)
    return () => window.removeEventListener(PROFILE_UPDATED_EVENT, onProfileUpdated)
  }, [showUser])

  // Back can bring a page out of the browser's memory just as it was before signing out.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted && isSupabaseConfigured && !AUTH_COOKIE.test(document.cookie)) showSignedOut()
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [showSignedOut])

  useEffect(
    () => () => {
      subscriptionRef.current?.unsubscribe()
      subscriptionRef.current = null
      depsRef.current = null
    },
    [],
  )

  return state
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

// First user-perceived character, so a name starting with an emoji isn't split in half.
function firstGrapheme(value: string): string {
  if (!value) return ''
  return new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value).containing(0)?.segment ?? ''
}

function AccountAvatar({ profile, avatarUrl }: { profile: NavProfile | null; avatarUrl: string | null }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const initial = firstGrapheme((profile?.display_name || profile?.username || '').trim())

  let content: ReactNode
  if (avatarUrl && avatarUrl !== failedUrl) {
    content = (
      <Image
        className={s.avatarImage}
        src={avatarUrl}
        alt=""
        width={36}
        height={36}
        onError={() => setFailedUrl(avatarUrl)}
      />
    )
  } else if (profile?.emoji) {
    content = <span className={s.avatarEmoji}>{profile.emoji}</span>
  } else if (initial) {
    content = <span className={s.avatarInitial}>{initial}</span>
  } else {
    content = (
      <svg className={s.avatarIcon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="8.5" r="4" />
        <path d="M4 20.5c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
      </svg>
    )
  }

  const color = profile?.color && HEX_COLOR.test(profile.color) ? profile.color : undefined
  return (
    <span
      className={s.avatar}
      style={color ? ({ '--chip-color': color } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      {content}
    </span>
  )
}

type AccountLinkProps = {
  account: AccountState
  /** `bar` sits in the nav pill; `menu` is the larger mobile-menu version. */
  variant?: 'bar' | 'menu'
  onNavigate?: () => void
}

export default function AccountLink({ account, variant = 'bar', onNavigate }: AccountLinkProps) {
  const pathname = usePathname()
  const inMenu = variant === 'menu'

  if (account.status === 'disabled') return null

  // Reserve the slot until we know, so nothing jumps.
  if (account.status === 'pending') {
    return <span className={inMenu ? s.menuAccountPlaceholder : s.accountPlaceholder} aria-hidden="true" />
  }

  if (account.status === 'signedOut') {
    const isLogin = pathname === '/login'
    return (
      <Link
        href="/login"
        prefetch={false}
        className={inMenu ? s.menuLogin : s.login}
        aria-current={isLogin ? 'page' : undefined}
        onClick={onNavigate}
      >
        Sign in
      </Link>
    )
  }

  const { profile, avatarUrl } = account
  const isCurrent = isAccountPath(pathname)
  const name = profile?.display_name || (profile?.username ? `@${profile.username}` : null)

  if (inMenu) {
    return (
      <Link
        href="/account"
        prefetch={false}
        className={s.menuAccount}
        aria-current={isCurrent ? 'page' : undefined}
        onClick={onNavigate}
      >
        <AccountAvatar profile={profile} avatarUrl={avatarUrl} />
        <span className={s.menuAccountText}>
          <span>Account</span>
          {name && <span className={s.menuAccountName}>{name}</span>}
        </span>
      </Link>
    )
  }

  return (
    <AccountMenu username={profile?.username ?? null} isCurrent={isCurrent} onNavigate={onNavigate}>
      <AccountAvatar profile={profile} avatarUrl={avatarUrl} />
    </AccountMenu>
  )
}
