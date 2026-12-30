'use client'

import { useDeferredValue, useMemo, useRef, useState } from 'react'
import LiquidPattern from '../components/acid/LiquidPattern'
import RiderList from '../components/RiderList'
import type { Rider } from '../lib/riders'
import s from './page.module.css'

// Ignores case and accents, so "maquina" finds "Máquina".
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

const count = (n: number) => `${n} ${n === 1 ? 'player' : 'players'}`

export default function PlayersList({ riders }: { riders: Rider[] }) {
  const [query, setQuery] = useState('')
  // Laying out the sheet takes a while on a slow phone, so it can lag behind the typing.
  const shown = useDeferredValue(query.trim())
  const input = useRef<HTMLInputElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const barStart = useRef<HTMLDivElement>(null)

  const matches = useMemo(() => {
    const q = normalize(shown.replace(/^@/, ''))
    return q ? riders.filter((rider) => rider.keywords.some((k) => normalize(k).includes(q))) : riders
  }, [riders, shown])

  const search = (value: string) => {
    setQuery(value)
    // From halfway down the sheet, the results would be out of sight above. Go back to where the
    // bar starts to stick.
    if (!bar.current || !barStart.current) return
    const past = bar.current.getBoundingClientRect().top - barStart.current.getBoundingClientRect().top
    if (past > 0) window.scrollBy({ top: -past, behavior: 'instant' })
  }

  let empty: string | null = null
  if (riders.length === 0) empty = 'No players yet.'
  else if (matches.length === 0) empty = `No players match “${shown}”.`

  return (
    <>
      <div ref={barStart} />
      <div ref={bar} className={s.searchBar}>
        <input
          ref={input}
          type="search"
          className={s.search}
          placeholder="Search by name or handle"
          aria-label="Search players"
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {query && (
          <button
            type="button"
            className={s.clear}
            onClick={() => {
              search('')
              input.current?.focus()
            }}
          >
            Clear
          </button>
        )}
        <p className={s.status} role="status">
          {/* The whole sentence is set big below. */}
          {empty ? <span className={s.srOnly}>{empty}</span> : count(matches.length)}
          {empty && <span aria-hidden="true">{count(0)}</span>}
        </p>
      </div>
      <div className={s.sheet}>
        {empty ? (
          <div className={s.empty} aria-hidden="true">
            <p>{empty}</p>
            <LiquidPattern seed="empty" width={1400} height={600} stripes={26} />
          </div>
        ) : (
          <RiderList riders={matches} />
        )}
      </div>
    </>
  )
}
