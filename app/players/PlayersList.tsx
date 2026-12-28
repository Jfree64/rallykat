'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import RiderAvatar from '../components/ProfileEditor/RiderAvatar'
import { riderColorVars } from '../components/ProfileEditor/riderColor'
import type { Rider } from '../lib/riders'
import s from './page.module.css'

// Ignores case and accents, so "maquina" finds "Máquina".
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

export default function PlayersList({ riders }: { riders: Rider[] }) {
  const [query, setQuery] = useState('')

  const matches = useMemo(() => {
    const q = normalize(query.trim().replace(/^@/, ''))
    return q ? riders.filter((rider) => rider.keywords.some((k) => normalize(k).includes(q))) : riders
  }, [riders, query])

  return (
    <>
      <input
        type="search"
        className={s.search}
        placeholder="Search by name or handle"
        aria-label="Search players"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <p className={s.empty} role="status">
        {matches.length === 0 && (riders.length ? `No players match “${query.trim()}”.` : 'No players yet.')}
      </p>
      <ul className={s.list}>
        {matches.map((rider) => (
          <li key={rider.id}>
            <Link href={rider.href} className={s.row} style={riderColorVars(rider.color)} prefetch={false}>
              <span aria-hidden="true">
                <RiderAvatar
                  src={rider.avatarUrl}
                  emoji={rider.avatarUrl ? null : rider.emoji}
                  name={rider.name}
                  size="xs"
                  lazy
                />
              </span>
              <span className={s.names}>
                <span className={s.name}>{rider.name}</span>
                {rider.nickname && <span className={s.nickname}>“{rider.nickname}”</span>}
              </span>
              {rider.handle && <span className={s.handle}>{rider.handle}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
