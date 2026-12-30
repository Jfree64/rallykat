'use client'

import { useState } from 'react'
import { setBonus, setCorrection } from '../lib/raceNight/night'
import { nightResults } from '../lib/raceNight/results'
import type { Night, Rider } from '../lib/raceNight/types'
import s from './app.module.css'
import type { Update } from './RaceNightApp'
import { displayName, Sheet } from './ui'

const COSTUME = 'Costume'

const signed = (points: number) => (points < 0 ? `−${-points}` : `+${points}`)

interface Props {
  night: Night
  rider: Rider
  update: Update
}

/** Tonight's reasons, most used first, so giving the same one again is a single tap. */
function usualReasons(night: Night): string[] {
  const counts = new Map<string, number>()
  for (const { reason } of Object.values(night.bonuses)) if (reason) counts.set(reason, (counts.get(reason) ?? 0) + 1)
  const used = [...counts].sort(([, a], [, b]) => b - a).map(([reason]) => reason)
  return used.includes(COSTUME) ? used : [...used, COSTUME]
}

/** One tap gives the usual bonus. Another opens it, to change or remove it. */
export default function BonusButton({ night, rider, update }: Props) {
  const [open, setOpen] = useState(false)
  const bonus = night.bonuses[rider.id]
  const [reason] = usualReasons(night)
  const usual = night.rules.defaultBonus || 1

  return (
    <>
      <button
        type="button"
        className={s.bonusButton}
        data-on={bonus ? '' : undefined}
        onClick={() => (bonus ? setOpen(true) : update((n) => setBonus(n, rider.id, { points: usual, reason })))}
      >
        {bonus ? (
          <>
            <span className={s.srOnly}>Change the bonus for {displayName(rider)}: </span>
            <strong>{signed(bonus.points)}</strong> {bonus.reason ?? 'Bonus'}
          </>
        ) : (
          <>
            {signed(usual)} bonus
            <span className={s.srOnly}>
              {' '}
              for {displayName(rider)}: {reason}
            </span>
          </>
        )}
      </button>
      {open && <PointsSheet night={night} rider={rider} update={update} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Everything about one rider's points. Changes apply right away, so there's nothing to lose. */
export function PointsSheet({ night, rider, update, onClose }: Props & { onClose: () => void }) {
  const bonus = night.bonuses[rider.id]
  const usual = night.rules.defaultBonus || 1
  const fromHeats = nightResults({ ...night, corrections: {} }).find((r) => r.playerId === rider.id)?.points ?? 0
  const correction = night.corrections[rider.id]
  const points = correction ?? fromHeats
  // Kept as typed. The saved one is trimmed, which would swallow the space between two words.
  const [reason, setReason] = useState(bonus?.reason ?? usualReasons(night)[0])
  // Fixed while the sheet is open, or every letter typed would become a button.
  const [common] = useState(() => usualReasons(night).slice(0, 4))
  const set = (next: number, why = reason) => {
    setReason(why)
    update((n) => setBonus(n, rider.id, { points: next, reason: why }))
  }

  return (
    <Sheet title={`Points for ${displayName(rider)}`} onClose={onClose} closeLabel="Done">
      <Stepper
        label="Bonus"
        value={bonus?.points ?? 0}
        show={signed}
        // From nothing it's the usual bonus, and it can go below zero for a penalty.
        onChange={(step) => set(bonus ? bonus.points + step : step * usual)}
      />
      {bonus && (
        <>
          <div className={s.chips} role="group" aria-label="What it’s for">
            {common.map((why) => (
              <button key={why} type="button" aria-pressed={bonus.reason === why} onClick={() => set(bonus.points, why)}>
                {why}
              </button>
            ))}
          </div>
          <label className={s.field}>
            <span>What it’s for</span>
            <input
              className={s.input}
              value={reason}
              maxLength={60}
              autoComplete="off"
              onChange={(e) => set(bonus.points, e.target.value)}
            />
          </label>
          <button type="button" className={s.button} onClick={() => update((n) => setBonus(n, rider.id, null))}>
            Remove the bonus
          </button>
        </>
      )}

      {night.phase === 'racing' && (
        <>
          <Stepper
            label="Race points"
            value={points}
            onChange={(step) => update((n) => setCorrection(n, rider.id, Math.max(0, points + step)))}
          />
          {correction === undefined ? (
            <p className={s.muted}>
              Worked out from the heats. If who won is wrong, change that in the bracket and the points follow. Change them
              here only if the rules got it wrong.
            </p>
          ) : (
            <>
              <p className={s.warning}>Set by hand. The heats say {fromHeats}.</p>
              <button type="button" className={s.button} onClick={() => update((n) => setCorrection(n, rider.id, null))}>
                Use the points from the heats
              </button>
            </>
          )}
        </>
      )}
    </Sheet>
  )
}

function Stepper({ label, value, show = String, onChange }: {
  label: string
  value: number
  show?: (value: number) => string
  onChange: (step: 1 | -1) => void
}) {
  return (
    <div className={s.lapPicker} role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" className={s.stepper} onClick={() => onChange(-1)}>
        −<span className={s.srOnly}> one point fewer</span>
      </button>
      <output>{show(value)}</output>
      <button type="button" className={s.stepper} onClick={() => onChange(1)}>
        +<span className={s.srOnly}> one point more</span>
      </button>
    </div>
  )
}
