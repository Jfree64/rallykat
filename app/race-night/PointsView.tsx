'use client'

import { useState } from 'react'
import { totalPoints } from '../lib/points/scoring.ts'
import type { PointsRules } from '../lib/points/types.ts'
import { isFinished } from '../lib/raceNight/night'
import { journeyOf, nightResults } from '../lib/raceNight/results'
import type { Night } from '../lib/raceNight/types'
import s from './app.module.css'
import type { Update } from './RaceNightApp'
import BonusButton, { PointsSheet } from './BonusButton'
import { lookup, RiderName } from './ui'
import type { SyncStatus } from './useRaceNight'

const PLACES = ['1st', '2nd', '3rd']

/** Everyone's points, during the night and as its last step. */
export default function PointsView({ night, status, update }: { night: Night; status: SyncStatus; update: Update }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const rider = lookup(night)
  const finished = isFinished(night)
  const results = new Map(nightResults(night).map((result) => [result.playerId, result]))
  const points = (id: string) => totalPoints(results.get(id) ?? {})
  const place = (id: string) => results.get(id)?.place ?? 9
  const rows = [...night.riders].sort((a, b) => place(a.id) - place(b.id) || points(b.id) - points(a.id))
  const open = night.riders.find((r) => r.id === openId)

  const story = (id: string) => {
    const { outLevel, redeemed } = journeyOf(night.heats, id)
    const where = results.get(id)?.place
    return [
      where ? PLACES[where - 1] : outLevel ? `Out: R${outLevel}` : finished ? null : 'Still in',
      redeemed > 0 && `redeemed ${redeemed}×`,
      id in night.corrections && 'set by hand',
    ]
      .filter(Boolean)
      .join(' · ')
  }

  return (
    <div className={s.content}>
      <Published night={night} status={status} finished={finished} />

      <section aria-labelledby="points">
        <h2 id="points" className={s.label}>
          {finished ? 'Final points' : 'Points so far'}
        </h2>
        <ul className={`${s.list} ${s.columns}`}>
          {rows.map((r) => (
            <li key={r.id} className={s.pointsRow}>
              <button type="button" className={s.row} onClick={() => setOpenId(r.id)}>
                <RiderName rider={r} note={story(r.id)} />
                <strong className={s.score}>
                  {points(r.id)}
                  <span className={s.srOnly}> points. Change them</span>
                </strong>
              </button>
              <BonusButton night={night} rider={rider(r.id)!} update={update} />
            </li>
          ))}
        </ul>
        <Rules rules={night.rules} />
      </section>

      {open && <PointsSheet night={night} rider={open} update={update} onClose={() => setOpenId(null)} />}
    </div>
  )
}

/** Where these points are going, and whether they're there yet. */
function Published({ night, status, finished }: { night: Night; status: SyncStatus; finished: boolean }) {
  const { event } = night
  if (!event) return <p className={s.panel}>Practice nights never count.</p>
  if (event.typedTotals) {
    return (
      <p className={s.warning}>
        “{event.series}” keeps the season totals that were typed in by hand, so tonight’s points won’t be added. The heats
        still go online. To count tonight, move the race to another series in Sanity.
      </p>
    )
  }
  if (!finished) return <p className={s.muted}>They go on the leaderboard when the final is done.</p>
  return (
    <>
      {status.kind === 'saved' ? (
        <p className={s.success}>
          <strong>✓ Saved.</strong> {event.series ? 'They’ll be on the leaderboard within a minute or two.' : null}
        </p>
      ) : (
        <p className={s.panel}>Not online yet. They’re safe on this phone and go up by themselves.</p>
      )}
      {!event.series && (
        <p className={s.warning}>This race isn’t in a series, so it doesn’t count for a leaderboard. Add it to one in Sanity.</p>
      )}
      <p className={s.muted}>Fixes and bonuses you add now go online too.</p>
    </>
  )
}

function Rules({ rules }: { rules: PointsRules }) {
  const places = rules.places.slice(0, 3).map((points, i) => `${points} for ${PLACES[i]}`)
  return (
    <p className={s.muted}>
      {rules.showUp} for showing up and {rules.perWin} for each win until a rider’s first loss, except in redemption heats.
      The final adds {places.join(', ')}. Bonuses go on top.
    </p>
  )
}
