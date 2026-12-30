'use client'

import { useState, type CSSProperties } from 'react'
import {
  clearedHeats, correctResult, heatRiders, isReady, reopenHeat, withdrawRider,
} from '../lib/raceNight/night'
import { formatMs, standingOf } from '../lib/raceNight/timing'
import type { Heat, Night, RiderId } from '../lib/raceNight/types'
import s from './app.module.css'
import type { Update } from './RaceNightApp'
import { colorVars, displayName, heatName, lookup, RiderChoice, RiderName, roundName, Sheet } from './ui'

export default function BracketView({ night, update, say, onRun }: {
  night: Night
  update: Update
  say: (text: string) => void
  onRun: (heatId: string) => void
}) {
  const levels = [...new Set(night.heats.map((h) => h.level))]
  const current = night.heats.find((h) => !h.result)?.level ?? levels.at(-1)!
  const [level, setLevel] = useState(current)
  // The round being left, while it slides out.
  const [leaving, setLeaving] = useState<number | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const rider = lookup(night)
  const open = night.heats.find((h) => h.id === openId)

  const show = (next: number) => {
    if (next === level) return
    setLeaving(level)
    setLevel(next)
  }

  const slideOf = (l: number) => {
    if (leaving === null) return ''
    const forward = level > leaving
    if (l === level) return forward ? s.fromRight : s.fromLeft
    return `${s.leaving} ${forward ? s.toLeft : s.toRight}`
  }

  return (
    <div className={s.content}>
      <div className={s.segments} style={{ '--count': levels.length, '--at': levels.indexOf(level) } as CSSProperties} role="group" aria-label="Round">
        {levels.map((l) => (
          <button key={l} type="button" aria-pressed={l === level} onClick={() => show(l)}>
            {l === levels.at(-1) ? 'Final' : `R${l}`}
            <span className={s.srOnly}>{l === levels.at(-1) ? '' : `, round ${l}`}</span>
          </button>
        ))}
      </div>

      <div className={s.rounds} data-sliding={leaving === null ? undefined : ''}>
        {levels
          .filter((l) => l === level || l === leaving)
          .map((l) => (
            <div
              key={l}
              className={`${s.roundPanel} ${slideOf(l)}`}
              inert={l !== level}
              onAnimationEnd={(e) => e.target === e.currentTarget && l === level && setLeaving(null)}
            >
              <h2 className={s.label}>{roundName(night, l)}</h2>
              <ol className={`${s.list} ${s.columns}`}>
                {night.heats
                  .filter((h) => h.level === l)
                  .map((heat) => (
                    <li key={heat.id}>
                      <button type="button" className={s.bracketHeat} onClick={() => setOpenId(heat.id)}>
                        <span className={s.bracketHead}>
                          <span>{heat.level === levels.at(-1) ? 'Final' : `Heat ${heat.round}`}</span>
                          <span>{stateOf(night, heat)}</span>
                        </span>
                        {heat.slots.map((slot, i) => (
                          <BracketRider key={i} night={night} heat={heat} slot={i} rider={rider} />
                        ))}
                      </button>
                    </li>
                  ))}
              </ol>
            </div>
          ))}
      </div>

      {open && (
        <HeatSheet
          key={open.id}
          night={night}
          heat={open}
          update={update}
          say={say}
          onClose={() => setOpenId(null)}
          onRun={() => {
            setOpenId(null)
            onRun(open.id)
          }}
        />
      )}
    </div>
  )
}

function stateOf(night: Night, heat: Heat): string {
  if (heat.result) return heat.result.walkover ? 'Walkover' : heat.result.winner ? 'Done' : 'No winner'
  if (heat.run) return 'Racing now'
  return isReady(night, heat) ? 'Ready' : 'Waiting'
}

function BracketRider({ night, heat, slot: index, rider }: {
  night: Night
  heat: Heat
  slot: number
  rider: ReturnType<typeof lookup>
}) {
  const slot = heat.slots[index]
  const { result, run } = heat
  if (!slot.rider) {
    const source = slot.from ? night.heats.find((h) => h.id === slot.from) : null
    const gone = slot.dropped.at(-1)
    return (
      <span className={s.bracketEmpty}>
        {gone ? `${displayName(rider(gone))} dropped out` : source && !source.result ? `Winner of heat ${source.round}` : 'Redemption'}
      </span>
    )
  }
  const won = result?.winner === slot.rider
  const second = result?.second === slot.rider
  const time = run ? standingOf(run, slot.rider, heat.laps) : null
  return (
    <span className={`${s.bracketRider} ${won ? s.won : result ? s.lost : ''}`} style={colorVars(rider(slot.rider))}>
      <RiderName rider={rider(slot.rider)} />
      <span className={s.choiceNote}>
        {[slot.redemption && 'Redemption', time?.dnf ? 'DNF' : time?.finishMs != null && formatMs(time.finishMs), won ? 'Won' : second ? '2nd' : null]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </span>
  )
}

function HeatSheet({ night, heat, update, say, onClose, onRun }: {
  night: Night
  heat: Heat
  update: Update
  say: (text: string) => void
  onClose: () => void
  onRun: () => void
}) {
  const [mode, setMode] = useState<'look' | 'correct' | 'again' | { drop: RiderId }>('look')
  const [winner, setWinner] = useState<RiderId | null>(heat.result?.winner ?? null)
  const [second, setSecond] = useState<RiderId | null>(heat.result?.second ?? null)
  const rider = lookup(night)
  const riders = heatRiders(heat)
  const threeUp = riders.length === 3

  if (typeof mode === 'object') {
    return (
      <Sheet title={`${displayName(rider(mode.drop))} dropped out?`} onClose={() => setMode('look')}>
        <p>They’re out for the night. When this heat comes up you can bring back a redemption rider or call a walkover.</p>
        <button
          type="button"
          className={s.danger}
          onClick={() => {
            update((n) => withdrawRider(n, mode.drop))
            onClose()
          }}
        >
          They’re out
        </button>
      </Sheet>
    )
  }

  if (mode === 'correct' || mode === 'again') {
    const changed = winner !== heat.result?.winner || second !== (heat.result?.second ?? null)
    const valid = mode === 'again' || (changed && winner !== null && (!threeUp || (second !== null && second !== winner)))
    const apply = (n: Night) => (mode === 'again' ? reopenHeat(n, heat.id) : correctResult(n, heat.id, { winner, second }))
    const cleared = valid ? clearedHeats(night, apply(night), heat.id) : []
    return (
      <Sheet title={mode === 'again' ? 'Run this heat again?' : 'Change the result'} onClose={() => setMode('look')}>
        {mode === 'again' ? (
          <p>Its result and times are wiped.</p>
        ) : (
          <>
            <RiderChoice
              legend="Who won?"
              name="correct-winner"
              choices={riders.map((id) => ({ id }))}
              value={winner}
              onChange={(id) => {
                setWinner(id)
                if (id === second) setSecond(winner)
              }}
              rider={rider}
            />
            {threeUp && (
              <RiderChoice
                legend="Who was second?"
                name="correct-second"
                choices={riders.filter((id) => id !== winner).map((id) => ({ id }))}
                value={second}
                onChange={setSecond}
                rider={rider}
              />
            )}
          </>
        )}
        {cleared.length > 0 && (
          <div className={s.warning} role="alert">
            <p>
              {cleared.length === 1 ? 'This heat was' : 'These heats were'} raced with the old result and will have to be run again:
            </p>
            <ul>
              {cleared.map((h) => (
                <li key={h.id}>
                  {heatName(night, h)}: {heatRiders(h).map((id) => displayName(rider(id))).join(' vs ')}
                </li>
              ))}
            </ul>
          </div>
        )}
        <button
          type="button"
          className={cleared.length || mode === 'again' ? s.danger : s.primary}
          disabled={!valid}
          onClick={() => {
            if (update(apply)) say(mode === 'again' ? 'Ready to run again.' : 'Result changed.')
            onClose()
          }}
        >
          {mode === 'again' ? 'Wipe it and run again' : cleared.length ? 'Change it and clear those' : 'Change result'}
        </button>
      </Sheet>
    )
  }

  return (
    <Sheet title={heatName(night, heat)} onClose={onClose} closeLabel="Close">
      {heat.run && heat.result && (
        <ul className={s.list}>
          {riders.map((id) => {
            const time = standingOf(heat.run!, id, heat.laps)
            return (
              <li key={id} className={s.timeRow}>
                <RiderName rider={rider(id)} />
                <span className={s.choiceNote}>
                  {time.dnf ? 'DNF' : time.finishMs !== null ? formatMs(time.finishMs) : 'No time'}
                  {time.splits.length > 0 && ` (${time.splits.map(formatMs).join(', ')})`}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {heat.result ? (
        <>
          {riders.length > 1 && (
            <button type="button" className={s.button} onClick={() => setMode('correct')}>
              Change the result
            </button>
          )}
          <button type="button" className={s.button} onClick={() => setMode('again')}>
            Run it again
          </button>
        </>
      ) : isReady(night, heat) ? (
        <button type="button" className={s.primary} onClick={onRun}>
          {heat.run ? 'Go to this heat' : 'Run this heat next'}
        </button>
      ) : (
        <p className={s.muted}>Waiting for earlier heats.</p>
      )}
      {!heat.result && !heat.run && riders.map((id) => (
        <button key={id} type="button" className={s.button} onClick={() => setMode({ drop: id })}>
          {displayName(rider(id))} dropped out
        </button>
      ))}
    </Sheet>
  )
}
