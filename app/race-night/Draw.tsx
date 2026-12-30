'use client'

import { useState } from 'react'
import { buildHeats, riderCountProblem, shuffle, swapPlaces } from '../lib/raceNight/bracket'
import { backToRegister, setDraw, startRacing } from '../lib/raceNight/night'
import type { Night, RiderId } from '../lib/raceNight/types'
import s from './app.module.css'
import { useArmed } from './hooks'
import type { Update } from './RaceNightApp'
import { BracketSummary } from './Register'
import { colorVars, Confirm, displayName, lookup, RiderName } from './ui'

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
export const randomDraw = (night: Night): RiderId[] => shuffle(night.riders.map((r) => r.id), random)

export default function Draw({ night, update, say }: { night: Night; update: Update; say: (text: string) => void }) {
  const [picked, setPicked] = useState<number | null>(null)
  const [swapped, setSwapped] = useState(false)
  const [asking, setAsking] = useState(false)
  const armed = useArmed('draw')
  const rider = lookup(night)
  const problem = riderCountProblem(night.draw.length)
  const heats = problem ? [] : buildHeats(night.draw).filter((h) => h.level === 1)

  const reshuffle = () => {
    update((n) => setDraw(n, randomDraw(n)))
    setPicked(null)
    setSwapped(false)
    say('Shuffled.')
  }

  const pick = (place: number) => {
    if (picked === null) return setPicked(place)
    if (picked !== place) {
      update((n) => setDraw(n, swapPlaces(n.draw, picked, place)))
      setSwapped(true)
      say(`Swapped ${displayName(rider(night.draw[picked]))} and ${displayName(rider(night.draw[place]))}.`)
    }
    setPicked(null)
  }

  return (
    <>
      <div className={s.content}>
        <div className={s.buttonRow}>
          <button type="button" className={s.button} onClick={() => update(backToRegister)}>
            Edit riders
          </button>
          <button type="button" className={s.button} onClick={() => (swapped ? setAsking(true) : reshuffle())}>
            Shuffle
          </button>
        </div>
        <p className={s.muted} aria-live="polite">
          {picked === null
            ? 'To swap two riders, tap one and then the other.'
            : `Now tap who ${displayName(rider(night.draw[picked]))} swaps with.`}
        </p>
        {problem && <p className={s.warning}>{problem}</p>}

        <ol className={`${s.list} ${s.columns}`}>
          {heats.map((heat) => (
            <li key={heat.id} className={s.heatCard}>
              <h2 className={s.label}>Heat {heat.round}</h2>
              {heat.slots.map((slot, i) => {
                const place = (heat.round - 1) * 2 + i
                if (!slot.rider) {
                  return (
                    <p key={i} className={s.emptyPlace}>
                      Redemption, picked on the night
                    </p>
                  )
                }
                const who = rider(slot.rider)
                return (
                  <button
                    key={i}
                    type="button"
                    className={s.row}
                    style={colorVars(who)}
                    aria-pressed={picked === place}
                    onClick={() => pick(place)}
                  >
                    <RiderName rider={who} />
                    <span className={s.rowAction}>{picked === place ? 'Picked' : 'Swap'}</span>
                  </button>
                )
              })}
            </li>
          ))}
        </ol>
      </div>

      <div className={s.dock}>
        <p className={s.dockNote}>
          <strong>{night.draw.length} riders</strong> <BracketSummary count={night.draw.length} />
        </p>
        <button
          type="button"
          className={s.primary}
          disabled={problem !== null || !armed}
          onClick={() => update(startRacing)}
        >
          Start racing
        </button>
      </div>

      {asking && (
        <Confirm title="Shuffle again?" action="Shuffle" onConfirm={reshuffle} onClose={() => setAsking(false)}>
          <p>The swaps you made will be lost.</p>
        </Confirm>
      )}
    </>
  )
}
