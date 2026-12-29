import type { CSSProperties } from 'react'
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
  onSelect: (playerId: string, button: HTMLButtonElement) => void
}

export default function PlayerRow({ row, isFinal, outcome, selected, onSelect }: Props) {
  const { player, won, rank } = row
  if (!player) return <li className={`${s.player} ${s.tbd}`}>TBD</li>

  const note = outcome ?? (rank ? PLACES[rank] : null)
  const solid = outcome === 'Through' || outcome === 'Won' || (won && !note)
  const classes = [s.player, won && s.won, selected && s.selected].filter(Boolean).join(' ')
  const name = playerName(player)
  return (
    <li>
      <button
        type="button"
        className={classes}
        data-outcome={outcome?.toLowerCase()}
        aria-pressed={selected}
        onClick={(e) => {
          e.stopPropagation() // Clicks on the bracket itself clear the selection.
          onSelect(player._id, e.currentTarget)
        }}
      >
        <span className={s.emoji} aria-hidden="true">
          {player.emoji}
        </span>
        {isFinal ? (
          // Shrinks to stay on one line.
          <span className={s.finalName}>
            <span style={{ '--em': (measure(name).em + 0.1).toFixed(2) } as CSSProperties}>{name}</span>
          </span>
        ) : (
          <span className={s.name}>{name}</span>
        )}
        {' '}
        {/* A solid name with a line leading on already says so. */}
        {solid ? <span className={s.srOnly}>{outcome ?? 'Won'}</span> : note && <span className={s.note}>{note}</span>}
      </button>
    </li>
  )
}
