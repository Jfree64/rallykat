'use client'

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { SeasonPoints } from '../../lib/points/types.ts'
import type { Rider } from '../../lib/riders'
import LiquidPattern from '../acid/LiquidPattern'
import { measure } from '../acid/fitText'
import { FINAL_ROW, getPath, hasBracket, layoutBracket, playerName, type BracketHeat } from './geometry'
import Lines from './Lines'
import MatchCard from './MatchCard'
import PlayerInfo from './PlayerInfo'
import s from './index.module.css'

export interface BracketProps {
  heats?: BracketHeat[] | null
  /** Profile details by Sanity player id. */
  riders?: Record<string, Rider>
  /** Points by season, by Sanity player id. */
  seasons?: Record<string, SeasonPoints[]>
}

const NAME_TRACKING = -0.02

export default function Bracket({ heats, riders, seasons }: BracketProps) {
  const layout = useMemo(() => (hasBracket(heats) ? layoutBracket(heats!) : null), [heats])
  const [selected, setSelected] = useState<string | null>(null)
  const path = useMemo(() => (layout && selected ? getPath(layout, selected) : null), [layout, selected])
  const [currentRound, setCurrentRound] = useState(0)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLButtonElement | null>(null)

  const clear = useCallback(() => {
    setSelected(null)
    // Closing the card would otherwise drop keyboard focus. The winner's name is hidden until it's gone.
    requestAnimationFrame(() => openerRef.current?.focus({ preventScroll: true }))
  }, [])

  useEffect(() => {
    if (!selected) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) clear()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [selected, clear])

  if (!layout) return null

  const { rounds, edges, height, winner, winnerY } = layout
  const selectedPlayer = selected
    ? rounds.flatMap((round) => round.heats.flatMap((heat) => heat.rows)).find((row) => row.player?._id === selected)?.player
    : null

  const select = (playerId: string, button: HTMLButtonElement) => {
    openerRef.current = button
    setSelected((current) => (current === playerId ? null : playerId))
  }

  const columnOf = (index: number) => scrollerRef.current?.querySelectorAll<HTMLElement>('[data-round]')[index]

  const onScroll = () => {
    const scroller = scrollerRef.current
    if (!scroller) return
    // At the far end the last round may not reach the left edge.
    const atEnd = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 4
    const edge = scroller.getBoundingClientRect().left + scroller.clientWidth * 0.4
    const passed = rounds.filter((_, i) => (columnOf(i)?.getBoundingClientRect().left ?? Infinity) < edge)
    setCurrentRound(atEnd ? rounds.length - 1 : Math.max(0, passed.length - 1))
  }

  const goTo = (index: number) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Also up or down: later rounds sit halfway down the bracket.
    columnOf(index)
      ?.querySelector('li')
      ?.scrollIntoView({ inline: 'start', block: 'nearest', behavior: still ? 'auto' : 'smooth' })
  }

  const single = rounds.length === 1
  const classes = [s.bracket, selected && s.picked, single && s.single, winner && s.hasWinner].filter(Boolean).join(' ')
  const name = winner && measure(playerName(winner), NAME_TRACKING)

  return (
    <div className={classes} style={{ '--height': height, '--final-row': FINAL_ROW } as CSSProperties} onClick={() => setSelected(null)}>
      {!single && (
        <div className={s.tabs} role="group" aria-label="Go to a round" onClick={(e) => e.stopPropagation()}>
          {rounds.map((round, i) => (
            <button
              key={round.level}
              type="button"
              className={s.tab}
              aria-current={i === currentRound ? 'true' : undefined}
              onClick={() => goTo(i)}
            >
              <span className={s.roundName}>{round.label}</span> <span className={s.laps}>{round.laps}</span>
            </button>
          ))}
        </div>
      )}

      <p className={s.srOnly} role="status">
        {selectedPlayer &&
          path &&
          `${playerName(selectedPlayer)}: ${path.stats.wins} ${path.stats.wins === 1 ? 'win' : 'wins'}, ${path.stats.losses} ${path.stats.losses === 1 ? 'loss' : 'losses'}`}
      </p>

      <div className={s.stage}>
        <div ref={scrollerRef} className={s.scroller} onScroll={onScroll}>
          <div className={s.sheet} style={{ '--rounds': rounds.length } as CSSProperties}>
            {rounds.map((round, column) => (
              <Fragment key={round.level}>
                <section className={round.isFinal ? `${s.round} ${s.finalRound}` : s.round} data-round>
                  <h3 className={s.roundHeader}>
                    <span className={s.roundName}>{round.label}</span> <span className={s.laps}>{round.laps}</span>
                  </h3>
                  <ol className={s.heats} role="list">
                    {round.heats.map((heat) => (
                      <MatchCard
                        key={heat.key}
                        heat={heat}
                        isFinal={round.isFinal}
                        selected={selected}
                        outcome={path?.outcomes.get(heat.key)}
                        onSelect={select}
                      />
                    ))}
                  </ol>
                  {/* A rider who skipped this round: their line runs behind it. */}
                  <div className={s.skipped}>
                    <Lines edges={edges} column={column} height={height} selected={selected} straight />
                  </div>
                  {path?.redemptions
                    .filter((again) => again.column === column)
                    .map((again) => (
                      <div
                        key={again.to}
                        className={s.again}
                        style={{ '--from': again.from, '--to': again.to } as CSSProperties}
                        aria-hidden="true"
                      />
                    ))}
                </section>
                {column < rounds.length - 1 && (
                  <div className={s.gap}>
                    <Lines edges={edges} column={column} height={height} selected={selected} />
                  </div>
                )}
              </Fragment>
            ))}

            {winner && name && (
              <>
                <div className={s.finish} style={{ '--y': winnerY } as CSSProperties} aria-hidden="true" />
                <button
                  type="button"
                  className={s.winner}
                  aria-label={`Winner: ${playerName(winner)}`}
                  aria-pressed={selected === winner._id}
                  style={{ '--em': name.em.toFixed(3), '--start': name.start.toFixed(3) } as CSSProperties}
                  onClick={(e) => {
                    e.stopPropagation()
                    select(winner._id, e.currentTarget)
                  }}
                >
                  <span className={s.winnerName}>
                    {/* The outlines behind it, then the name. */}
                    {[3, 2, 1, 0].map((copy) => (
                      <span key={copy} className={copy ? s.echo : undefined} style={{ '--copy': copy } as CSSProperties}>
                        {/* Short names repeat until the page cuts them off. */}
                        {copy ? `${playerName(winner)} `.repeat(4) : playerName(winner)}
                      </span>
                    ))}
                  </span>
                </button>
              </>
            )}
            {/* The same spot, waiting for a winner. */}
            {!winner && (
              <>
                {!single && <div className={s.gap} aria-hidden="true" />}
                <div className={s.waiting}>
                  <LiquidPattern seed="finish" width={280} height={single ? 280 : 1300} stripes={single ? 9 : 13} />
                </div>
              </>
            )}
          </div>
        </div>

        {selectedPlayer && path && (
          <div className={s.rail}>
            <PlayerInfo
              player={selectedPlayer}
              rider={riders?.[selectedPlayer._id]}
              seasons={seasons?.[selectedPlayer._id]}
              stats={path.stats}
              finalRank={path.rank ?? undefined}
              onClose={clear}
            />
          </div>
        )}
      </div>
    </div>
  )
}
