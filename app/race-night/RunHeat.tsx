'use client'

import { useCallback, useEffect, useState } from 'react'
import type { LapSource } from '../lib/raceNight/lapSource'
import { createTapSource } from '../lib/raceNight/lapSource'
import {
  clearRedemption, confirmHeat, fillWithRedemption, heatRiders, openPlaces, readyHeats, redemptionPool, reinstateRider,
  reopenHeat, setLaps, setRun, unstart, withdrawRider,
} from '../lib/raceNight/night'
import { pointsFor } from '../lib/raceNight/points'
import { formatMs, isRunOver, newRun, proposeResult, recordLap, standingOf, toggleDnf, undoLap } from '../lib/raceNight/timing'
import type { Heat, HeatRun, LapEvent, Night, RiderId } from '../lib/raceNight/types'
import s from './app.module.css'
import { useClock, useFocusOnChange } from './hooks'
import type { Update } from './RaceNightApp'
import { colorVars, Confirm, displayName, heatName, lookup, RiderChoice, RiderName, Sheet } from './ui'

// The one place laps come from. Swap or add a source here for a timing system.
const taps = createTapSource()

interface Props {
  night: Night
  heat: Heat
  update: Update
  say: (text: string) => void
  onPick: (heatId: string | null) => void
}

export const stageOf = (heat: Heat): 'next' | 'running' | 'review' =>
  !heat.run ? 'next' : isRunOver(heat.run, heatRiders(heat), heat.laps) ? 'review' : 'running'

export default function RunHeat(props: Props) {
  const { night, heat, update } = props
  const { run } = heat
  const riders = heatRiders(heat)
  const stage = stageOf(heat)
  const over = stage === 'review'
  const screen = `${heat.id}-${stage}`
  const heading = useFocusOnChange<HTMLHeadingElement>(screen)

  const change = useCallback(
    (edit: (run: HeatRun, heat: Heat) => HeatRun, quiet = true) =>
      update(
        (n) => {
          // Always from the latest night, so two quick taps can't overwrite each other.
          const current = n.heats.find((h) => h.id === heat.id)
          return current?.run && !current.result ? setRun(n, heat.id, edit(current.run, current)) : n
        },
        { quiet },
      ),
    [heat.id, update],
  )

  useLaps(taps, run !== null && !over, (event) => {
    change((r, h) => recordLap(r, event, heatRiders(h), h.laps))
  })

  const title = (
    <h2 ref={heading} tabIndex={-1} className={s.heatTitle}>
      {heatName(night, heat)}
      <span className={s.heatMeta}>
        {heat.laps} lap{heat.laps === 1 ? '' : 's'}
        {riders.length === 3 ? ' · 3-up' : ''}
      </span>
    </h2>
  )

  if (!run) return <UpNext key={screen} {...props} title={title} />
  if (!over) return <Running key={screen} {...props} run={run} title={title} change={change} />
  return <Review key={screen} {...props} run={run} title={title} change={change} />
}

function useLaps(source: LapSource, active: boolean, onLap: (event: LapEvent) => void) {
  useEffect(() => (active ? source.subscribe(onLap) : undefined))
}

type Change = (edit: (run: HeatRun, heat: Heat) => HeatRun, quiet?: boolean) => void

// ---- Before the start ----

function UpNext({ night, heat, update, say, onPick, title }: Props & { title: React.ReactNode }) {
  const [sheet, setSheet] = useState<'drop' | 'other' | null>(null)
  const rider = lookup(night)
  const riders = heatRiders(heat)
  const places = openPlaces(night, heat)
  const others = readyHeats(night).filter((h) => h.id !== heat.id)
  const untouched = night.heats.every((h) => !h.result && !h.run)
  const isFinal = heat.id === night.heats.at(-1)?.id
  const winner = riders[0]
  const suggested = redemptionPool(night, heat.id)[0]

  return (
    <>
      <div className={s.content}>
        {title}
        <ul className={s.lineup}>
          {heat.slots.map((slot, place) =>
            slot.rider ? (
              <li key={place} className={s.lineupRider} style={colorVars(rider(slot.rider))}>
                <RiderName rider={rider(slot.rider)} full />
                {slot.redemption && (
                  <button type="button" className={s.sideButton} onClick={() => update((n) => clearRedemption(n, heat.id, place))}>
                    Change<span className={s.srOnly}> {displayName(rider(slot.rider))}</span>
                  </button>
                )}
              </li>
            ) : (
              <li key={place}>
                <Redemption night={night} heat={heat} place={place} update={update} />
              </li>
            ),
          )}
        </ul>

        <div className={s.lapPicker}>
          <span id="laps-label">Laps</span>
          <button type="button" className={s.stepper} disabled={heat.laps <= 1} onClick={() => update((n) => setLaps(n, heat.id, heat.laps - 1))}>
            −<span className={s.srOnly}> one lap fewer</span>
          </button>
          <output aria-labelledby="laps-label">{heat.laps}</output>
          <button type="button" className={s.stepper} disabled={heat.laps >= 20} onClick={() => update((n) => setLaps(n, heat.id, heat.laps + 1))}>
            +<span className={s.srOnly}> one lap more</span>
          </button>
        </div>

        <div className={s.buttonRow}>
          {riders.length === 1 && (
            <button
              type="button"
              className={s.button}
              onClick={() => {
                if (update((n) => confirmHeat(n, heat.id, { winner }, Date.now()))) say(`Walkover for ${displayName(rider(winner))}`)
              }}
            >
              Walkover for {displayName(rider(winner))}
            </button>
          )}
          {riders.length === 0 && !isFinal && (
            <button
              type="button"
              className={s.button}
              onClick={() => {
                if (update((n) => confirmHeat(n, heat.id, { winner: null }, Date.now()))) say('Heat skipped')
              }}
            >
              Skip this heat
            </button>
          )}
          {riders.length > 0 && (
            <button type="button" className={s.button} onClick={() => setSheet('drop')}>
              Rider dropped out
            </button>
          )}
          {others.length > 0 && (
            <button type="button" className={s.button} onClick={() => setSheet('other')}>
              Run another heat
            </button>
          )}
          {untouched && (
            <button type="button" className={s.button} onClick={() => update(unstart)}>
              Back to the draw
            </button>
          )}
        </div>
      </div>

      <div className={s.dock}>
        {riders.length >= 2 ? (
          <>
            {places.length > 0 && <p className={s.dockNote}>You can start with {riders.length}, or fill the open place first.</p>}
            <button
              type="button"
              className={s.start}
              onClick={() => update((n) => setRun(n, heat.id, n.heats.find((h) => h.id === heat.id)?.run ?? newRun(Date.now())), { quiet: true })}
            >
              Start
            </button>
          </>
        ) : (
          <>
            <p className={s.dockNote}>
              {riders.length ? `${displayName(rider(winner))} needs someone to race.` : 'Nobody still racing needs this heat.'}
            </p>
            <button
              type="button"
              className={s.primary}
              disabled={!suggested}
              onClick={() => update((n) => fillWithRedemption(n, heat.id, places[0], suggested))}
            >
              {suggested ? `Bring back ${displayName(rider(suggested))}` : 'Nobody to bring back'}
            </button>
          </>
        )}
      </div>

      {sheet === 'drop' && (
        <Sheet title="Who dropped out?" onClose={() => setSheet(null)}>
          <p>They’re out for the night. Next you can bring back a redemption rider or call a walkover.</p>
          {riders.map((id) => (
            <button
              key={id}
              type="button"
              className={s.danger}
              onClick={() => {
                update((n) => withdrawRider(n, id))
                setSheet(null)
              }}
            >
              {displayName(rider(id))} is out
            </button>
          ))}
        </Sheet>
      )}
      {sheet === 'other' && (
        <Sheet title="Run another heat" onClose={() => setSheet(null)}>
          {others.map((h) => (
            <button
              key={h.id}
              type="button"
              className={s.row}
              onClick={() => {
                onPick(h.id)
                setSheet(null)
              }}
            >
              <span className={s.riderText}>
                <span className={s.riderMain}>{heatName(night, h)}</span>
                <span className={s.riderSub}>
                  {h.slots.map((slot) => (slot.rider ? displayName(rider(slot.rider)) : 'redemption')).join(' vs ')}
                </span>
              </span>
            </button>
          ))}
        </Sheet>
      )}
    </>
  )
}

const SHOWN_AT_FIRST = 3

function Redemption({ night, heat, place, update }: { night: Night; heat: Heat; place: number; update: Update }) {
  const [all, setAll] = useState(false)
  const rider = lookup(night)
  const pool = redemptionPool(night, heat.id)
  const outIn = new Map(pointsFor(night).map((p) => [p.rider, p]))
  const dropped = heat.slots[place].dropped.at(-1)
  const shown = all ? pool : pool.slice(0, SHOWN_AT_FIRST)

  return (
    <div className={s.panel}>
      <h3 className={s.label}>{dropped ? `${displayName(rider(dropped))} dropped out` : 'Open place'}: bring someone back</h3>
      {pool.length === 0 && <p className={s.muted}>Nobody is out yet, so there’s no one to bring back.</p>}
      {shown.map((id, i) => {
        const { outLevel, redeemed } = outIn.get(id)!
        return (
          <button key={id} type="button" className={s.row} style={colorVars(rider(id))} onClick={() => update((n) => fillWithRedemption(n, heat.id, place, id))}>
            <RiderName rider={rider(id)} />
            <span className={s.choiceNote}>
              {i === 0 ? 'Suggested · ' : ''}
              {redeemed ? `back ${redeemed}× already` : `out in round ${outLevel}`}
            </span>
          </button>
        )
      })}
      {pool.length > SHOWN_AT_FIRST && !all && (
        <button type="button" className={s.button} onClick={() => setAll(true)}>
          Show all {pool.length}
        </button>
      )}
      {pool.length > 0 && <p className={s.muted}>Redemption never adds points.</p>}
      {dropped && (
        <button type="button" className={s.button} onClick={() => update((n) => reinstateRider(n, dropped))}>
          Put {displayName(rider(dropped))} back
        </button>
      )}
    </div>
  )
}

// ---- Racing ----

function Running({ night, heat, update, run, title, change }: Props & { run: HeatRun; title: React.ReactNode; change: Change }) {
  const [sheet, setSheet] = useState<'more' | 'restart' | null>(null)
  const now = useClock(true)
  const rider = lookup(night)
  const riders = heatRiders(heat)
  const last = run.laps.at(-1)

  return (
    <div className={s.running}>
      <div className={s.runningTop}>
        {title}
        <p className={s.clock} role="timer" aria-label="Heat time">
          {formatMs(now - run.startedAt)}
        </p>
      </div>

      <div className={s.lapButtons}>
        {riders.map((id) => {
          const { lapsLeft, splits, finishMs, dnf } = standingOf(run, id, heat.laps)
          const done = finishMs !== null || dnf
          return (
            <button
              key={id}
              type="button"
              className={s.lapButton}
              style={colorVars(rider(id))}
              // Not `disabled`: a rider's button shouldn't lose focus or let a tap fall through.
              aria-disabled={done}
              onClick={() => {
                if (done) return
                taps.tap(id)
                navigator.vibrate?.(40)
              }}
            >
              <RiderName rider={rider(id)} />
              <span className={s.lapsLeft}>
                {dnf ? (
                  'DNF'
                ) : finishMs !== null ? (
                  formatMs(finishMs)
                ) : (
                  <>
                    <strong>{lapsLeft}</strong> lap{lapsLeft === 1 ? '' : 's'} left
                  </>
                )}
              </span>
              <span className={s.lapSplit}>
                {done ? (dnf ? 'Did not finish' : 'Finished') : splits.length ? `Last lap ${formatMs(splits.at(-1)!)}` : 'Tap each time they pass'}
              </span>
            </button>
          )
        })}
      </div>

      <div className={s.runningBar}>
        <button type="button" className={s.button} disabled={!last} onClick={() => change(undoLap)}>
          Undo {last ? displayName(rider(last.riderId)) : 'tap'}
        </button>
        <button type="button" className={s.button} onClick={() => setSheet('more')}>
          DNF / end
        </button>
      </div>

      {sheet === 'more' && (
        <Sheet title="This heat" onClose={() => setSheet(null)} closeLabel="Keep racing">
          {riders.map((id) => (
            <button
              key={id}
              type="button"
              className={s.button}
              onClick={() => {
                change((r) => toggleDnf(r, id))
                setSheet(null)
              }}
            >
              {displayName(rider(id))}: {run.dnf.includes(id) ? 'still racing after all' : 'did not finish'}
            </button>
          ))}
          <button
            type="button"
            className={s.button}
            onClick={() => {
              change((r) => ({ ...r, endedAt: Date.now() }))
              setSheet(null)
            }}
          >
            End now and pick the winner
          </button>
          <button type="button" className={s.danger} onClick={() => setSheet('restart')}>
            Restart this heat
          </button>
        </Sheet>
      )}
      {sheet === 'restart' && (
        <Confirm title="Restart this heat?" action="Restart" onClose={() => setSheet(null)} onConfirm={() => update((n) => reopenHeat(n, heat.id))}>
          <p>The clock and laps so far are wiped.</p>
        </Confirm>
      )}
    </div>
  )
}

// ---- Confirming the result ----

function Review({ night, heat, update, say, onPick, run, title, change }: Props & {
  run: HeatRun
  title: React.ReactNode
  change: Change
}) {
  const rider = lookup(night)
  const riders = heatRiders(heat)
  const proposal = proposeResult(run, riders, heat.laps)
  const [winner, setWinner] = useState<RiderId | null>(proposal.winner)
  const [second, setSecond] = useState<RiderId | null>(proposal.second)
  const [sheet, setSheet] = useState<'restart' | 'nobody' | null>(null)
  const threeUp = riders.length === 3
  const isFinal = heat.id === night.heats.at(-1)?.id

  const choices = proposal.order.map((r) => ({
    id: r.riderId,
    note: r.dnf ? 'DNF' : r.finishMs !== null ? formatMs(r.finishMs) : `${r.laps} of ${heat.laps} laps`,
  }))
  const ready = winner !== null && (!threeUp || (second !== null && second !== winner))

  const finish = (result: RiderId | null) => {
    if (!update((n) => confirmHeat(n, heat.id, { winner: result, second }, Date.now()))) return
    say(result ? `${displayName(rider(result))} wins` : 'No winner: open place next round')
    onPick(null)
  }

  return (
    <>
      <div className={s.content}>
        {title}
        {proposal.tooClose && (
          <p className={s.warning} role="alert">
            Too close to call from taps. You decide, or run it again.
          </p>
        )}
        {run.endedAt !== null && !proposal.winner && !proposal.tooClose && (
          <p className={s.muted}>Not everyone’s laps were tapped, so pick who won.</p>
        )}
        <RiderChoice
          legend="Who won?"
          name="winner"
          choices={choices}
          value={winner}
          onChange={(id) => {
            setWinner(id)
            // Swap them, so correcting a mix-up is one tap.
            if (id === second) setSecond(winner)
          }}
          rider={rider}
        />
        {threeUp && (
          <RiderChoice
            legend="Who was second?"
            name="second"
            choices={choices.filter((c) => c.id !== winner)}
            value={second}
            onChange={setSecond}
            rider={rider}
          />
        )}
        <div className={s.buttonRow}>
          {(run.laps.length > 0 || run.endedAt !== null || run.dnf.length > 0) && (
            <button
              type="button"
              className={s.button}
              onClick={() =>
                // A heat that ended because everyone is out has no tap to undo.
                change((r) => (r.endedAt === null && r.dnf.length === riders.length ? { ...r, dnf: r.dnf.slice(0, -1) } : undoLap(r)))
              }
            >
              {run.endedAt !== null ? 'Keep racing' : run.dnf.length === riders.length ? 'Undo DNF' : 'Undo last tap'}
            </button>
          )}
          <button type="button" className={s.button} onClick={() => setSheet('restart')}>
            Run it again
          </button>
          {!isFinal && (
            <button type="button" className={s.button} onClick={() => setSheet('nobody')}>
              Nobody won
            </button>
          )}
        </div>
      </div>

      <div className={s.dock}>
        <button type="button" className={s.primary} disabled={!ready} onClick={() => finish(winner)}>
          {!winner ? 'Pick the winner' : !ready ? 'Pick who was second' : `Confirm ${displayName(rider(winner))}`}
        </button>
      </div>

      {sheet === 'restart' && (
        <Confirm title="Run this heat again?" action="Run it again" onClose={() => setSheet(null)} onConfirm={() => update((n) => reopenHeat(n, heat.id))}>
          <p>These times are wiped.</p>
        </Confirm>
      )}
      {sheet === 'nobody' && (
        <Confirm title="Nobody won?" action="Nobody goes through" onClose={() => setSheet(null)} onConfirm={() => finish(null)}>
          <p>Everyone in this heat is out, and their place in the next round goes to redemption.</p>
        </Confirm>
      )}
    </>
  )
}
