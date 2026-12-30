'use client'

import { useState } from 'react'
import { buildHeats, fullHeats, moveHeat, riderCountProblem, shuffle, swapPlaces } from '../lib/raceNight/bracket'
import { backToRegister, setDraw, startRacing } from '../lib/raceNight/night'
import type { Night, RiderId } from '../lib/raceNight/types'
import s from './app.module.css'
import type { Update } from './RaceNightApp'
import { BracketSummary } from './Register'
import { colorVars, Confirm, displayName, lookup, RiderName } from './ui'
import { useDrag } from './useDrag'

/** A rider's place in the draw, or a heat, both counted from 0. */
type Item = { kind: 'rider' | 'heat'; index: number }

const keyOf = ({ kind, index }: Item) => `${kind}:${index}`
const fromKey = (key: string): Item => {
  const [kind, index] = key.split(':')
  return { kind: kind as Item['kind'], index: Number(index) }
}

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
export const randomDraw = (night: Night): RiderId[] => shuffle(night.riders.map((r) => r.id), random)

export default function Draw({ night, update, say }: { night: Night; update: Update; say: (text: string) => void }) {
  const [picked, setPicked] = useState<Item | null>(null)
  const [swapped, setSwapped] = useState(false)
  const [asking, setAsking] = useState(false)
  const rider = lookup(night)
  const problem = riderCountProblem(night.draw.length)
  const heats = problem ? [] : buildHeats(night.draw).filter((h) => h.level === 1)

  const reshuffle = () => {
    update((n) => setDraw(n, randomDraw(n)))
    setPicked(null)
    setSwapped(false)
    say('Shuffled.')
  }

  const nameAt = (place: number) => displayName(rider(night.draw[place]))

  /** Riders trade places. A heat moves to the other one's spot with both its riders. */
  const place = (from: Item, to: Item) => {
    setPicked(null)
    if (from.kind !== to.kind || from.index === to.index) return
    const [a, b] = [from.index, to.index]
    update((n) => setDraw(n, from.kind === 'rider' ? swapPlaces(n.draw, a, b) : moveHeat(n.draw, a, b)))
    setSwapped(true)
    say(from.kind === 'rider' ? `Swapped ${nameAt(a)} and ${nameAt(b)}` : `Heat ${a + 1} is now heat ${b + 1}`)
  }
  const { drag, onPointerDown, onClickCapture } = useDrag((from, to) => place(fromKey(from), fromKey(to)))

  // The same without dragging: tap one, then the other.
  const pick = (item: Item) => (picked?.kind === item.kind ? place(picked, item) : setPicked(item))
  const isPicked = (item: Item) => picked !== null && keyOf(picked) === keyOf(item)

  const dragProps = (item: Item) => ({
    'data-drag': keyOf(item),
    'data-dragging': drag?.key === keyOf(item) ? '' : undefined,
    'data-over': drag?.over === keyOf(item) ? (fromKey(drag.key).index < item.index ? 'after' : 'before') : undefined,
  })
  const handle = (
    <span className={s.handle} onPointerDown={onPointerDown} aria-hidden="true">
      <svg viewBox="0 0 20 14" focusable="false">
        <path d="M0 0h20v3H0zM0 5.5h20v3H0zM0 11h20v3H0z" />
      </svg>
    </span>
  )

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
            ? 'Drag a rider onto another to swap them, or a heat to move it. Or tap one, then the other.'
            : picked.kind === 'rider'
              ? `Now tap who ${nameAt(picked.index)} swaps with.`
              : `Now tap the heat whose spot heat ${picked.index + 1} takes.`}
        </p>
        {problem && <p className={s.warning}>{problem}</p>}

        <ol className={`${s.list} ${s.columns}`} onClickCapture={onClickCapture}>
          {heats.map((heat) => {
            const item: Item = { kind: 'heat', index: heat.round - 1 }
            // The ones that need redemption riders have to stay last.
            const movable = item.index < fullHeats(night.draw)
            return (
              <li key={heat.id} className={s.heatCard} {...(movable && dragProps(item))}>
                <h2 className={s.label}>
                  {movable ? (
                    <button type="button" className={s.heatHandle} aria-pressed={isPicked(item)} onClick={() => pick(item)}>
                      <span>
                        Heat {heat.round}
                        <span className={s.srOnly}>: move</span>
                      </span>
                      {handle}
                    </button>
                  ) : (
                    `Heat ${heat.round}`
                  )}
                </h2>
                {heat.slots.map((slot, i) => {
                  const seat: Item = { kind: 'rider', index: item.index * 2 + i }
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
                      aria-pressed={isPicked(seat)}
                      onClick={() => pick(seat)}
                      {...dragProps(seat)}
                    >
                      <RiderName rider={who} />
                      <span className={s.srOnly}>, swap</span>
                      {handle}
                    </button>
                  )
                })}
              </li>
            )
          })}
        </ol>
      </div>

      <div className={s.dock} data-drag-edge>
        <p className={s.dockNote}>
          <strong>{night.draw.length} riders</strong> <BracketSummary count={night.draw.length} />
        </p>
        <button
          type="button"
          className={s.primary}
          disabled={problem !== null}
          onClick={() => update(startRacing)}
        >
          Start racing
        </button>
      </div>

      {asking && (
        <Confirm title="Shuffle again?" action="Shuffle" onConfirm={reshuffle} onClose={() => setAsking(false)}>
          <p>The changes you made will be lost.</p>
        </Confirm>
      )}
    </>
  )
}
