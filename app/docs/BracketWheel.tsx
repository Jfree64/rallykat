import { seededRandom } from '../components/acid/random'
import s from './docs.module.css'

// A full bracket bent into a wheel. Every spoke at the rim is a rider: 24 of them race 12 heats,
// then 6, then 3, and the three winners meet at the hub.

const RIDERS = 24
/** How far from the hub riders start, and then where each round's heats are. */
const RADII = [441, 352, 258, 164]
const HUB = 78

const point = (radius: number, turn: number) => {
  const angle = turn * Math.PI * 2
  return `${(radius * Math.sin(angle)).toFixed(1)} ${(-radius * Math.cos(angle)).toFixed(1)}`
}

/** From where a rider starts the round, in to the heat, and round to where its winner leaves. */
const ride = (round: number, from: number, to: number) =>
  `M${point(RADII[round], from)}L${point(RADII[round + 1], from)}` +
  `A${RADII[round + 1]} ${RADII[round + 1]} 0 0 ${to > from ? 1 : 0} ${point(RADII[round + 1], to)}`

/** The drawing on the front of the docs. */
export default function BracketWheel() {
  const random = seededRandom('RallyKat')
  const rounds: { won: string; lost: string }[] = []
  let riders = Array.from({ length: RIDERS }, (_, i) => (i + 0.5) / RIDERS)

  for (let round = 0; round < RADII.length - 1; round++) {
    let won = ''
    let lost = ''
    const winners: number[] = []
    for (let i = 0; i < riders.length; i += 2) {
      const middle = (riders[i] + riders[i + 1]) / 2
      const winner = random() > 0.5 ? 0 : 1
      won += ride(round, riders[i + winner], middle)
      lost += ride(round, riders[i + 1 - winner], middle)
      winners.push(middle)
    }
    rounds.push({ won, lost })
    riders = winners
  }
  const last = RADII[RADII.length - 1]
  rounds.push({ won: riders.map((turn) => `M${point(last, turn)}L${point(HUB - 4, turn)}`).join(''), lost: '' })

  return (
    <figure className={s.wheel}>
      <svg viewBox="-492 -492 984 984" aria-hidden="true" focusable="false">
        <circle r={478} className={s.tire} />
        <circle r={446} className={s.rim} />
        {rounds.map(({ won, lost }, round) => (
          <g key={round} className={s.round} style={{ animationDelay: `${0.15 + round * 0.22}s` }}>
            <path d={lost} className={s.lost} />
            <path d={won} className={s.won} />
          </g>
        ))}
        <path className={s.hub} fillRule="evenodd" d={`M0 ${-HUB}a${HUB} ${HUB} 0 1 0 .1 0zM0 -26a26 26 0 1 0 .1 0z`} />
      </svg>
      <figcaption>A full bracket: 24 riders race 12 heats, then 6, then 3, then one final.</figcaption>
    </figure>
  )
}
