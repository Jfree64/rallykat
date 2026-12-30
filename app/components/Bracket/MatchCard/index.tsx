import type { CSSProperties, MouseEvent } from 'react'
import type { Outcome, PlacedHeat } from '../geometry'
import PlayerRow from '../PlayerRow'
import s from '../index.module.css'

interface Props {
  heat: PlacedHeat
  isFinal: boolean
  selected: string | null
  /** How this heat went for the selected rider. Undefined when they weren't in it. */
  outcome?: Outcome
  onSelect: (playerId: string, e: MouseEvent<HTMLButtonElement>) => void
}

export default function MatchCard({ heat, isFinal, selected, outcome, onSelect }: Props) {
  const inPath = outcome !== undefined
  const classes = [
    s.heat,
    !heat.decided && s.open,
    heat.redemption && s.redemption,
    isFinal && s.final,
    inPath && s.inPath,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <li className={classes} style={{ '--y': heat.y } as CSSProperties}>
      {heat.redemption && (
        <p className={s.stub}>
          <span>Redemption</span>
        </p>
      )}
      <ul className={s.players} role="list">
        {heat.rows.map((row, i) => {
          const isSelected = selected !== null && row.player?._id === selected
          return (
            <PlayerRow
              key={i}
              row={row}
              isFinal={isFinal}
              selected={isSelected}
              outcome={isSelected ? outcome : undefined}
              onSelect={onSelect}
            />
          )
        })}
      </ul>
    </li>
  )
}
