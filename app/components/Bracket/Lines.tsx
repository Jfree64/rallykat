import type { CSSProperties } from 'react'
import type { Edge } from './geometry'
import s from './index.module.css'

interface Props {
  edges: Edge[]
  /** The gap after this column. */
  column: number
  height: number
  selected: string | null
  /** Behind a round some riders skipped, instead of in the gap after it: nothing turns. */
  straight?: boolean
}

const WIDTH = 100

// Lines to different heats turn in different places when they'd otherwise run along each other.
function getTurns(edges: Edge[]): Map<Edge['to'], number> {
  const spans = new Map<Edge['to'], { top: number; bottom: number; lane: number }>()
  for (const { to, y } of edges) {
    const span = spans.get(to) ?? { top: to.y, bottom: to.y, lane: 0 }
    spans.set(to, { top: Math.min(span.top, y), bottom: Math.max(span.bottom, y), lane: 0 })
  }
  const placed: { top: number; bottom: number; lane: number }[] = []
  for (const span of spans.values()) {
    while (placed.some((other) => other.lane === span.lane && other.top < span.bottom && span.top < other.bottom)) span.lane++
    placed.push(span)
  }
  const lanes = Math.max(0, ...placed.map((span) => span.lane)) + 1
  return new Map([...spans].map(([to, { lane }]) => [to, (WIDTH * (lane + 1)) / (lanes + 1)]))
}

/** The connectors in the gap between two rounds, stretched to fit it. */
export default function Lines({ edges, column, height, selected, straight = false }: Props) {
  const passing = edges.filter(({ from, to }) => to.column > column && (straight ? from.column < column : from.column <= column))
  const turns = getTurns(passing.filter((edge) => edge.to.column === column + 1))
  const isOn = (edge: Edge) => selected !== null && edge.playerId === selected
  if (passing.length === 0) return null

  const draw = (shown: Edge[]) =>
    shown.map((edge) => {
      const turn = straight ? undefined : turns.get(edge.to)
      return (
        <path
          key={`${edge.from.key}-${edge.to.key}-${edge.playerId}`}
          className={edge.playerId ? undefined : s.planned}
          // One that skips a round just passes through.
          d={turn === undefined ? `M0 ${edge.y}H${WIDTH}` : `M0 ${edge.y}H${turn}V${edge.to.y}H${WIDTH}`}
        />
      )
    })
  const box = {
    viewBox: `0 0 ${WIDTH} ${height}`,
    preserveAspectRatio: 'none',
    'aria-hidden': true,
    focusable: false,
  }
  const path = passing.filter(isOn)

  return (
    <>
      <svg className={s.lines} {...box}>
        {draw(passing.filter((edge) => !edge.playerId))}
        {draw(passing.filter((edge) => edge.playerId && !isOn(edge)))}
      </svg>
      {/* The selected rider's line goes on top, and is drawn round by round. */}
      {path.length > 0 && (
        <svg key={selected} className={`${s.lines} ${s.path}`} style={{ '--column': column } as CSSProperties} {...box}>
          {draw(path)}
        </svg>
      )}
    </>
  )
}
