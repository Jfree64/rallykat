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

const count = (n: number) => `${n} ${n === 1 ? 'player' : 'players'}`

export default function PlayersList({ riders }: { riders: Rider[] }) {
  const [query, setQuery] = useState('')

  const matches = useMemo(() => {
    const q = normalize(query.trim().replace(/^@/, ''))
    return q ? riders.filter((rider) => rider.keywords.some((k) => normalize(k).includes(q))) : riders
  }, [riders, query])

  const ranked = matches.filter((rider) => rider.rank)
  const unranked = matches.filter((rider) => !rider.rank)

  let status = count(matches.length)
  if (riders.length === 0) status = 'No players yet.'
  else if (matches.length === 0) status = `No players match “${query.trim()}”.`

  return (
    <>
      <div className={s.searchBar}>
        <input
          type="search"
          className={s.search}
          placeholder="Search by name or handle"
          aria-label="Search players"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <p className={s.status} role="status">
        {status}
      </p>
      {ranked.length > 0 && (
        <section className={s.group} aria-labelledby="ranked">
          <h2 id="ranked" className={s.groupTitle}>
            Most Wanted
          </h2>
          <ol className={s.list}>
            {ranked.map((rider) => (
              <Row key={rider.id} rider={rider} />
            ))}
          </ol>
        </section>
      )}
      {unranked.length > 0 && (
        <section className={s.group} aria-labelledby="unranked">
          <h2 id="unranked" className={s.groupTitle}>
            {ranked.length > 0 ? 'More players' : 'Players'}
          </h2>
          <ul className={`${s.list} ${s.unranked}`}>
            {unranked.map((rider) => (
              <Row key={rider.id} rider={rider} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function Row({ rider }: { rider: Rider }) {
  return (
    <li>
      <Link href={rider.href} className={s.row} style={riderColorVars(rider.color)} prefetch={false}>
        {rider.rank && (
          <span className={rider.rank <= 3 ? `${s.rank} ${s.podium}` : s.rank}>
            <span className={s.srOnly}>Rank </span>
            {rider.rank}
          </span>
        )}
        <span aria-hidden="true">
          <RiderAvatar
            src={rider.avatarUrl}
            emoji={rider.avatarUrl ? null : rider.emoji}
            name={rider.name}
            size="sm"
            lazy
          />
        </span>
        <span className={s.names}>
          <span className={s.name}>{rider.name}</span>
          {(rider.nickname || rider.handle) && (
            <span className={s.secondary}>
              {rider.nickname && <span className={s.nickname}>“{rider.nickname}”</span>}
              {rider.handle && <span className={s.handle}>{rider.handle}</span>}
            </span>
          )}
        </span>
        {rider.points !== null && (
          <span className={s.points}>
            {rider.points}
            <span className={s.unit}> pts</span>
          </span>
        )}
      </Link>
    </li>
  )
}
