import type { CSSProperties, MouseEvent } from 'react'
import { measure } from '../../acid/fitText'
import { playerName, type BracketRow, type Outcome } from '../geometry'
import s from '../index.module.css'

const PLACES = { 1: '1st', 2: '2nd', 3: '3rd' }

interface Props {
  row: BracketRow
  /** Set big, in Nord. */
  isFinal: boolean
  /** Set when this rider is the selected one. */
  outcome?: Outcome
  selected: boolean
  onSelect: (playerId: string, e: MouseEvent<HTMLButtonElement>) => void
}

export default function PlayerRow({ row, isFinal, outcome, selected, onSelect }: Props) {
  const { player, won, rank } = row
  if (!player) return <li className={`${s.player} ${s.tbd}`}>TBD</li>

  const note = outcome ?? (rank ? PLACES[rank] : null)
  const solid = outcome === 'Through' || outcome === 'Won' || (won && !note)
  const classes = [s.player, won && s.won, selected && s.selected].filter(Boolean).join(' ')
  const name = playerName(player)
  // A solid name with a line leading on already says so.
  const result = solid ? <span className={s.srOnly}>{outcome ?? 'Won'}</span> : note && <span className={s.note}>{note}</span>
  return (
    <li>
      <button
        type="button"
        className={classes}
        data-outcome={outcome?.toLowerCase()}
        aria-pressed={selected}
        onClick={(e) => onSelect(player._id, e)}
      >
        <span className={s.emoji} aria-hidden="true">
          {player.emoji}
        </span>
        {isFinal ? (
          <>
            {/* Shrinks to stay on one line. */}
            <span className={s.finalName}>
              <span style={{ '--em': (measure(name).em + 0.1).toFixed(2) } as CSSProperties}>{name}</span>
            </span>{' '}
            {result}
          </>
        ) : (
          <span className={s.text}>
            <span className={s.name}>{name}</span> {result}
          </span>
        )}
      </button>
    </li>
  )
}
