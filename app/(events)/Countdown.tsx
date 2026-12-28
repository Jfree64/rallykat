'use client'

import { COUNTDOWN_PLACEHOLDER, formatCountdown } from './races'
import useNow from './useNow'
import s from './page.module.css'

/** Inline DD:HH:MM:SS countdown for an event row. */
export default function Countdown({ target }: { target: number }) {
  const now = useNow()

  if (now === null) {
    return <span className={s.pending}>{COUNTDOWN_PLACEHOLDER}</span>
  }
  return <span>{formatCountdown(target - now)}</span>
}
