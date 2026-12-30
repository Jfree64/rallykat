'use client'

import { useMemo, useRef, useState, type FormEvent } from 'react'
import { MAX_RIDERS, planBracket, riderCountProblem } from '../lib/raceNight/bracket'
import { addRider, nameKey, removeRider, sameName, setDraw } from '../lib/raceNight/night'
import type { Night, Rider } from '../lib/raceNight/types'
import s from './app.module.css'
import BonusButton from './BonusButton'
import { randomDraw } from './Draw'
import { displayName, RiderName } from './ui'
import type { Update } from './RaceNightApp'

/** Enough to scroll through without slowing an old phone down. */
const MAX_RESULTS = 40

export function BracketSummary({ count }: { count: number }) {
  const plan = planBracket(count)
  if (!plan) return <span>{riderCountProblem(count)}</span>
  return (
    <span>
      {plan.heatsPerRound.join(' → ')} heats, {plan.finalSize}-up final
      {plan.redemption > 0 && `, ${plan.redemption} redemption place${plan.redemption === 1 ? '' : 's'}`}
    </span>
  )
}

export default function Register({ night, roster, update, say }: {
  night: Night
  roster: Rider[]
  update: Update
  say: (text: string) => void
}) {
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  const registered = useMemo(() => new Set(night.riders.map((r) => r.id)), [night.riders])
  const key = nameKey(query)
  const matches = useMemo(() => {
    const free = roster.filter((r) => !registered.has(r.id))
    if (!key) return free
    const starts = (r: Rider) => nameKey(r.name).startsWith(key) || nameKey(r.nickname).startsWith(key)
    return free
      .filter((r) => nameKey(r.name).includes(key) || nameKey(r.nickname).includes(key))
      .sort((a, b) => Number(starts(b)) - Number(starts(a)))
  }, [roster, registered, key])
  const already = key ? night.riders.filter((r) => nameKey(r.name).includes(key) || nameKey(r.nickname).includes(key)) : []

  const count = night.riders.length
  const add = (rider: Rider) => {
    if (update((n) => addRider(n, rider))) say(`${count + 1}: ${displayName(rider)} is in`)
    setQuery('')
    setAdding(false)
    // Ready for the next name without another tap, but only if they were typing.
    if (key) searchRef.current?.focus()
  }

  return (
    <>
      <div className={s.content}>
        <section aria-labelledby="find">
          <h2 id="find" className={s.srOnly}>
            Add riders
          </h2>
          <input
            ref={searchRef}
            type="search"
            className={s.input}
            placeholder="Find a rider"
            aria-label="Find a rider by name or nickname"
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setAdding(false)
            }}
          />
          {already.length > 0 && (
            <p className={s.muted}>Already registered: {already.map((r) => displayName(r)).join(', ')}</p>
          )}
          {key && !adding && (
            <button type="button" className={s.button} onClick={() => setAdding(true)}>
              + New rider “{query.trim()}”
            </button>
          )}
          {adding && <NewRider name={query.trim()} everyone={[...roster, ...night.riders]} registered={registered} onAdd={add} />}
        </section>

        {count > 0 && !key && (
          // Closed, so adding someone doesn't move the next name out from under a thumb.
          <details className={s.details}>
            <summary>Racing tonight ({count})</summary>
            <ul className={`${s.list} ${s.columns}`}>
              {night.riders.map((r) => (
                <li key={r.id} className={s.splitRow}>
                  <span className={s.row}>
                    <RiderName rider={r} full />
                    {r.isNew && <span className={s.tag}>New</span>}
                  </span>
                  <BonusButton night={night} rider={r} update={update} />
                  <button type="button" className={s.sideButton} onClick={() => update((n) => removeRider(n, r.id))}>
                    <span aria-hidden="true">✕</span>
                    <span className={s.srOnly}>Remove {displayName(r)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}

        <section aria-labelledby="known">
          <h2 id="known" className={s.label}>
            {key ? 'Matches' : 'Past riders'}
          </h2>
          {matches.length === 0 ? (
            <p className={s.muted}>
              {key ? 'Nobody new by that name.' : roster.length ? 'Everyone is registered.' : 'No past riders loaded. You can still add people by name.'}
            </p>
          ) : (
            <ul className={`${s.list} ${s.columns}`}>
              {matches.slice(0, MAX_RESULTS).map((r) => (
                <li key={r.id}>
                  <button type="button" className={s.row} onClick={() => add(r)}>
                    <RiderName rider={r} full />
                    <span className={s.rowAction}>
                      Add<span className={s.srOnly}> {displayName(r)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {matches.length > MAX_RESULTS && <p className={s.muted}>Search to see {matches.length - MAX_RESULTS} more.</p>}
        </section>
      </div>

      <div className={s.dock}>
        <p className={s.dockNote}>
          <strong>
            {count} rider{count === 1 ? '' : 's'}
          </strong>{' '}
          <BracketSummary count={count} />
        </p>
        <button
          type="button"
          className={s.primary}
          disabled={riderCountProblem(count) !== null}
          onClick={() => {
            // A draw that's already been made is kept, with late riders added at the end.
            const same = night.draw.length === count && night.riders.every((r) => night.draw.includes(r.id))
            update((n) => setDraw(n, same ? n.draw : keepDraw(n) ?? randomDraw(n)))
          }}
        >
          {night.draw.length ? 'Back to the draw' : count > MAX_RIDERS ? 'Too many riders' : 'Draw the bracket'}
        </button>
      </div>
    </>
  )
}

function keepDraw(night: Night): string[] | null {
  if (!night.draw.length) return null
  const ids = night.riders.map((r) => r.id)
  return [...night.draw.filter((id) => ids.includes(id)), ...ids.filter((id) => !night.draw.includes(id))]
}

function NewRider({ name: initial, everyone, registered, onAdd }: {
  name: string
  everyone: Rider[]
  registered: Set<string>
  onAdd: (rider: Rider) => void
}) {
  const [name, setName] = useState(initial)
  const [nickname, setNickname] = useState('')
  const [emoji, setEmoji] = useState('')

  const people = [...new Map(everyone.map((r) => [r.id, r])).values()]
  const twins = sameName(people, name)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onAdd({
      id: `rider-${crypto.randomUUID()}`,
      name: name.trim().slice(0, 80),
      nickname: nickname.trim().slice(0, 80) || null,
      emoji: emoji.trim().slice(0, 40) || null,
      color: null,
      isNew: true,
    })
  }

  return (
    <form className={s.panel} onSubmit={submit}>
      <label className={s.field}>
        <span>Name</span>
        <input className={s.input} value={name} maxLength={80} required autoComplete="off" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className={s.fieldRow}>
        <label className={s.field}>
          <span>Nickname (optional)</span>
          <input className={s.input} value={nickname} maxLength={80} autoComplete="off" onChange={(e) => setNickname(e.target.value)} />
        </label>
        <label className={s.field}>
          <span>Emoji</span>
          <input className={s.input} value={emoji} maxLength={16} autoComplete="off" onChange={(e) => setEmoji(e.target.value)} />
        </label>
      </div>
      {twins.map((twin) => (
        <div key={twin.id} className={s.warning}>
          <p>
            {twin.name} {registered.has(twin.id) ? 'is already registered.' : 'has raced before. Is this them?'}
          </p>
          {!registered.has(twin.id) && (
            <button type="button" className={s.primary} onClick={() => onAdd(twin)}>
              Yes, add {displayName(twin)}
            </button>
          )}
        </div>
      ))}
      <button type="submit" className={twins.length ? s.button : s.primary}>
        {twins.length ? 'No, add someone new' : `Add ${name.trim() || 'rider'}`}
      </button>
    </form>
  )
}
