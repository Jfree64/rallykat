import type { CSSProperties } from 'react'
import { seededRandom } from '../components/acid/random'
import DrawIn from './DrawIn'
import s from './docs.module.css'

// A full bracket bent into a wheel. Each pair of spokes at the rim is one of the 12 heats in round 1.
// They lead in to 6, then 3, and the three winners meet at the hub.

const SPOKES = 24
/** How far from the hub the spokes start, and then where each round's heats are. */
const RADII = [441, 352, 258, 164]
const HUB = 78
/** Line widths. The same as in the CSS. */
const WON = 15
const LOST = 4
/** How far the lines get in a second. */
const SPEED = 330
const START = 0.25

interface Heat {
  winner: number
  loser: number
  /** Halfway between them, where the winner leaves. */
  middle: number
}

/** A point on the spoke at this turn, or on a line `aside` it. */
const point = (radius: number, turn: number, aside = 0) => {
  const angle = turn * Math.PI * 2 + Math.asin(aside / radius)
  return `${(radius * Math.sin(angle)).toFixed(1)} ${(-radius * Math.cos(angle)).toFixed(1)}`
}

const arc = (radius: number, clockwise: boolean, to: string) =>
  `A${radius.toFixed(1)} ${radius.toFixed(1)} 0 0 ${clockwise ? 1 : 0} ${to}`

/** From where a rider starts the round, in to the heat, and round to where its winner leaves. */
const ride = (round: number, from: number, to: number) =>
  `M${point(RADII[round], from)}L${point(RADII[round + 1], from)}${arc(RADII[round + 1], to > from, point(RADII[round + 1], to))}`

/** The same as an outline, since a stroke can't taper. It ends as wide as the line it runs into. */
function wonShape(round: number, from: number, to: number, endWidth: number) {
  const start = RADII[round] + WON / 2
  const heat = RADII[round + 1]
  const clockwise = to > from
  const side = clockwise ? 1 : -1
  const wide = WON / 2
  const end = endWidth / 2
  const bend = (wide + end) / 2
  return (
    `M${point(start, from, -side * wide)}L${point(heat - wide, from, -side * wide)}` +
    arc(heat - bend, clockwise, point(heat - end, to, side * end)) +
    `L${point(heat + end, to, side * end)}` +
    arc(heat + bend, !clockwise, point(heat + wide, from, side * wide)) +
    `L${point(start, from, side * wide)}Z`
  )
}

function race() {
  const random = seededRandom('RallyKat')
  const rounds: Heat[][] = []
  let riders = Array.from({ length: SPOKES }, (_, i) => (i + 0.5) / SPOKES)
  while (rounds.length < RADII.length - 1) {
    const heats: Heat[] = []
    for (let i = 0; i < riders.length; i += 2) {
      const pair = [riders[i], riders[i + 1]]
      const first = random() > 0.5 ? 0 : 1
      heats.push({ winner: pair[first], loser: pair[1 - first], middle: (pair[0] + pair[1]) / 2 })
    }
    rounds.push(heats)
    riders = heats.map((heat) => heat.middle)
  }
  return rounds
}

/** The drawing on the front of the docs. */
export default function BracketWheel() {
  const rounds = race()
  const last = RADII[RADII.length - 1]

  // Each round sets off as the winners of the one before get there.
  let clock = START
  const timing = (length: number) => {
    const duration = length / SPEED
    const style = { '--length': `${Math.ceil(length)}px`, '--delay': `${clock.toFixed(2)}s`, '--duration': `${duration.toFixed(2)}s` }
    clock += duration
    return style as CSSProperties
  }

  return (
    <DrawIn className={s.wheel}>
      <svg viewBox="-492 -492 984 984" aria-hidden="true" focusable="false">
        <circle r={478} className={s.tire} />
        <circle r={446} className={s.rim} />
        {rounds.map((heats, round) => {
          const goesOn = (heat: Heat) => !rounds[round + 1] || rounds[round + 1].some(({ winner }) => winner === heat.middle)
          const inner = RADII[round + 1]
          const length = RADII[round] - inner + Math.abs(heats[0].middle - heats[0].winner) * Math.PI * 2 * inner
          return (
            <g key={round} style={timing(length)}>
              <path d={heats.map((heat) => ride(round, heat.loser, heat.middle)).join('')} className={`${s.drawn} ${s.lost}`} />
              {/* The outlines can't be drawn in themselves, so a line drawn over them lets them show. */}
              <mask id={`wheel-round-${round}`} maskUnits="userSpaceOnUse" x={-492} y={-492} width={984} height={984}>
                <path d={heats.map((heat) => ride(round, heat.winner, heat.middle)).join('')} className={`${s.drawn} ${s.reveal}`} />
              </mask>
              <path
                d={heats.map((heat) => wonShape(round, heat.winner, heat.middle, goesOn(heat) ? WON : LOST)).join('')}
                className={s.won}
                mask={`url(#wheel-round-${round})`}
              />
            </g>
          )
        })}
        <path
          d={rounds[rounds.length - 1].map(({ middle }) => `M${point(last, middle)}L${point(HUB - 4, middle)}`).join('')}
          className={`${s.drawn} ${s.final}`}
          style={timing(last - HUB + 4)}
        />
        <path className={s.hub} fillRule="evenodd" d={`M0 ${-HUB}a${HUB} ${HUB} 0 1 0 .1 0zM0 -26a26 26 0 1 0 .1 0z`} />
      </svg>
      <figcaption>A full bracket: 12 heats, then 6, then 3, then one final.</figcaption>
    </DrawIn>
  )
}
