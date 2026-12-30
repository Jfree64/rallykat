'use client'

import { useCallback, useEffect, useState } from 'react'
import { PROVISIONAL_POINTS, scoreFieldFor } from '../lib/raceNight/config'
import { isFinished } from '../lib/raceNight/night'
import { pointsFor } from '../lib/raceNight/points'
import type { Failure, PointsDone, PointsPlan } from '../lib/raceNight/server/store'
import type { Night, PointsTable } from '../lib/raceNight/types'
import s from './app.module.css'
import type { Update } from './RaceNightApp'
import { deviceId } from './storage'
import { displayName, lookup, RiderName } from './ui'
import type { SyncStatus } from './useRaceNight'

const PLACES = ['1st', '2nd', '3rd']

export default function PointsView({ night, status, update }: { night: Night; status: SyncStatus; update: Update }) {
  const rider = lookup(night)
  const finished = isFinished(night)
  const rows = pointsFor(night).sort(
    (a, b) => (a.points === null ? -1 : 0) - (b.points === null ? -1 : 0) || (b.points ?? 0) - (a.points ?? 0),
  )

  return (
    <div className={s.content}>
      {finished && <SeasonTotals night={night} status={status} />}

      <section aria-labelledby="points">
        <h2 id="points" className={s.label}>
          Tonight’s points
        </h2>
        <ul className={`${s.list} ${s.columns}`}>
          {rows.map((r) => (
            <li key={r.rider} className={s.timeRow}>
              <RiderName rider={rider(r.rider)} />
              <span className={s.choiceNote}>
                {[
                  r.place ? PLACES[r.place - 1] : r.points === null ? 'Still in' : r.outLevel ? `Out in round ${r.outLevel}` : null,
                  r.redeemed > 0 && `redeemed ${r.redeemed}×`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <strong className={s.score}>
                {r.points ?? '–'}
                <span className={s.srOnly}> points</span>
              </strong>
            </li>
          ))}
        </ul>
        <p className={s.muted}>Points are set by a rider’s first loss. Redemption never adds any, even for reaching the final.</p>
      </section>

      <TableEditor night={night} update={update} />
    </div>
  )
}

function TableEditor({ night, update }: { night: Night; update: Update }) {
  const set = (key: keyof PointsTable, index: number, value: number) =>
    update((n) => ({
      ...n,
      points: { ...n.points, [key]: n.points[key].map((v, i) => (i === index ? Math.min(100, Math.max(0, value)) : v)) },
    }))
  const isDefault = JSON.stringify(night.points) === JSON.stringify(PROVISIONAL_POINTS)

  const row = (key: keyof PointsTable, index: number, label: string) => (
    <div key={`${key}${index}`} className={s.lapPicker} role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" className={s.stepper} onClick={() => set(key, index, night.points[key][index] - 1)}>
        −<span className={s.srOnly}> one point fewer</span>
      </button>
      <output>{night.points[key][index]}</output>
      <button type="button" className={s.stepper} onClick={() => set(key, index, night.points[key][index] + 1)}>
        +<span className={s.srOnly}> one point more</span>
      </button>
    </div>
  )

  return (
    <details className={s.details}>
      <summary>Change points for tonight</summary>
      <p className={s.warning}>
        Provisional: 7, 6 and 5 for the final are a best guess from past season totals. Check them before adding points to
        the season.
      </p>
      {night.points.final.map((_, i) => row('final', i, `${PLACES[i]} in the final`))}
      {[...night.points.rounds.keys()].reverse().map((i) => row('rounds', i, `Out in round ${i + 1}`))}
      {!isDefault && (
        <button type="button" className={s.button} onClick={() => update((n) => ({ ...n, points: structuredClone(PROVISIONAL_POINTS) }))}>
          Back to the usual points
        </button>
      )}
    </details>
  )
}

type Answer = PointsDone | (Omit<Failure, 'code'> & { code: string })

/** The last step: shows what each rider gets, then adds it to the season once. */
function SeasonTotals({ night, status }: { night: Night; status: SyncStatus }) {
  const [plan, setPlan] = useState<PointsPlan | null>(null)
  const [added, setAdded] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const online = status.kind === 'saved'
  const series = night.event?.series

  const ask = useCallback(
    async (confirm?: string) => {
      setBusy(true)
      setProblem(null)
      try {
        const response = await fetch('/api/race-night/points', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventId: night.id, deviceId: deviceId(), version: night.version, confirm }),
          signal: AbortSignal.timeout(20_000),
        })
        const body = (await response.json()) as Answer
        if (body.ok) {
          setPlan(body.plan)
          setAdded(body.added)
        } else {
          if (body.plan) setPlan(body.plan)
          setProblem(body.message)
        }
      } catch {
        setProblem(
          confirm
            ? 'No answer, so it’s not clear whether the points were added. Try again: they can’t be added twice.'
            : 'Can’t check season totals without a connection.',
        )
      } finally {
        setBusy(false)
      }
    },
    [night.id, night.version],
  )

  // Fresh totals whenever the results online change.
  useEffect(() => {
    if (online && night.event) void ask()
  }, [ask, online, night.event])

  if (!night.event) {
    return <p className={s.panel}>Practice nights are never added to the season.</p>
  }
  if (!scoreFieldFor(series)) {
    return (
      <div className={s.warning}>
        <p>
          <strong>Season totals can’t be updated.</strong> {series ? `“${series}” has` : 'This event isn’t in a series, so it has'} no
          score field on players yet. Tonight’s points are below, and they’re saved with the race. See docs/race-night.md to
          set one up.
        </p>
      </div>
    )
  }

  const changes = plan?.lines.filter((line) => line.delta !== 0) ?? []
  const correcting = Boolean(plan?.appliedAt)
  return (
    <section className={s.panel} aria-labelledby="season">
      <h2 id="season" className={s.label}>
        {series} season
      </h2>
      {!online && <p>Waiting for the results to be saved online first.</p>}
      {problem && (
        <p className={s.warning} role="alert">
          {problem}
        </p>
      )}
      {added && !problem && (
        <p className={s.success} role="status">
          ✓ Tonight’s points are in the season totals.
        </p>
      )}
      {plan && !added && changes.length > 0 && (
        <>
          <p>
            {correcting
              ? 'Points were already added. Only the difference changes:'
              : 'Check these, then add them once. Skip this if you’ve already typed tonight’s points into Sanity.'}
          </p>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Rider</th>
                <th scope="col">{correcting ? 'Change' : 'Tonight'}</th>
                <th scope="col">Season</th>
              </tr>
            </thead>
            <tbody>
              {[...changes]
                .sort((a, b) => b.delta - a.delta)
                .map((line) => (
                  <tr key={line.rider}>
                    <th scope="row">{displayName(night.riders.find((r) => r.id === line.rider) ?? { name: line.name, nickname: null })}</th>
                    <td>{line.delta > 0 ? `+${line.delta}` : `−${-line.delta}`}</td>
                    <td>
                      {line.current} → <strong>{line.next}</strong>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}
      {online && !added && (
        <button type="button" className={s.primary} disabled={busy} onClick={() => void ask(plan?.id)}>
          {busy ? 'Checking…' : !plan ? 'Try again' : correcting ? 'Update season totals' : 'Add to season totals'}
        </button>
      )}
    </section>
  )
}
