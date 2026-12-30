import Link from 'next/link'
import { memo, useMemo, type CSSProperties } from 'react'
import { shownNickname } from '../../lib/profile'
import type { Rider } from '../../lib/riders'
import { measure } from '../acid/fitText'
import { liquidPath } from '../acid/liquidPath'
import LiquidPattern from '../acid/LiquidPattern'
import { seededRandom } from '../acid/random'
import { riderColorVars } from '../ProfileEditor/riderColor'
import { packSheet, type LabelFacts, type Placement, type SheetSize } from './pack'
import s from './index.module.css'

// The breakpoints are in index.module.css.
const SIZES = {
  phone: { columns: 6, widths: [2, 3, 4, 6], strips: [4, 6], talls: [3], letters: 4.6 },
  tablet: { columns: 8, widths: [2, 3, 4, 5], strips: [3, 4], talls: [2, 4], letters: 8 },
  desktop: { columns: 12, widths: [2, 3, 4, 5], strips: [3, 4], talls: [2, 3, 4], letters: 8.5 },
  wide: { columns: 16, widths: [2, 3, 4, 5], strips: [3, 4], talls: [2, 3, 4], letters: 8.5 },
} satisfies Record<string, SheetSize>

type SizeName = keyof typeof SIZES
const SIZE_NAMES = Object.keys(SIZES) as SizeName[]

const TRACKING = -0.02
const PATTERNS = ['players-h', 'players-i'] // Seeds that look good wherever they're cropped.
const ARTWORK = 520 // Each pattern is a square this big,
const CROP = 340 // and a label shows a square of it. Smaller, and the stripes turn into blobs.

type Silhouette = 'square' | 'cutTop' | 'cutBottom' | 'cutTwo' | 'round' | 'half'

// Every rider keeps their label's silhouette and layout, whatever size it's printed at.
function designOf(rider: Rider, startsLetter: boolean) {
  const random = seededRandom(`${rider.id} label`)
  const roll = random()
  let silhouette: Silhouette =
    roll < 0.16 ? 'square' : roll < 0.34 ? 'cutTop' : roll < 0.52 ? 'cutBottom' : roll < 0.68 ? 'cutTwo' : roll < 0.84 ? 'round' : 'half'
  // The letter needs a straight left edge.
  if (startsLetter && silhouette === 'round') silhouette = 'half'
  return {
    silhouette,
    layout: silhouette === 'half' ? 'b' : random() < 0.6 ? 'a' : 'c',
    solid: random() < 0.16,
    kink: Math.round(28 + random() * 50),
    pattern: Math.floor(random() * PATTERNS.length),
    crop: [Math.floor(random() * (ARTWORK - CROP)), Math.floor(random() * (ARTWORK - CROP))],
  }
}

// The letter a rider is filed under. Names like "@user" and "_name" go by their first letter.
function letterOf(rider: Rider): string {
  const first = rider.name.normalize('NFD').match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? '#'
  return /\p{N}/u.test(first) ? '#' : first
}

const wordsOf = (name: string) => name.split(/[\s-]+/)

// About how wide a name is in expanded Archivo, in em. Enough to size it so it fits.
function nameWidth(text: string): number {
  return Array.from(text).reduce((em, char) => {
    if (/[MWmw@]/.test(char)) return em + 1.08
    if (/[Iijl.,'’ -]/.test(char)) return em + 0.33
    if (/[frt]/.test(char)) return em + 0.45
    if (/[\p{Ll}\p{N}_]/u.test(char)) return em + 0.72
    return em + (/\p{Lu}/u.test(char) ? 0.88 : 1)
  }, 0)
}

const area = ({ x, y, width, height }: Placement) => `${y} / ${x} / span ${height} / span ${width}`

function Pattern({ index, crop: [x, y] }: { index: number; crop: number[] }) {
  return (
    <svg className={s.pattern} viewBox={`${x} ${y} ${CROP} ${CROP}`} preserveAspectRatio="xMidYMid slice" focusable="false">
      <use href={`#${PATTERNS[index]}`} />
    </svg>
  )
}

interface Props {
  /** In the order to read them. */
  riders: Rider[]
}

/** Riders as a sheet of die-cut labels. */
export default memo(function RiderList({ riders }: Props) {
  const sheet = useMemo(() => {
    const letters = riders.map(letterOf)
    const labels = riders.map((rider, i) => {
      const startsLetter = letters[i] !== letters[i - 1]
      return { rider, letter: startsLetter ? letters[i] : null, design: designOf(rider, startsLetter) }
    })
    const facts: LabelFacts[] = labels.map(({ rider, letter, design: { silhouette } }) => ({
      id: rider.id,
      name: rider.handle ? rider.name.length : 0,
      word: rider.handle ? Math.max(...wordsOf(rider.name).map((word) => word.length)) : 0,
      handle: (rider.handle ?? rider.name).length,
      photo: Boolean(rider.avatarUrl),
      tab: Boolean(letter),
      leftTaken: Boolean(letter) || silhouette === 'round',
      rightTaken: silhouette === 'round' || silhouette === 'half',
      notchable: silhouette !== 'round',
    }))
    const sizes = SIZE_NAMES.map((name) => ({ name, ...packSheet(facts, SIZES[name]) }))
    return { labels, sizes }
  }, [riders])

  return (
    <>
      {/* Drawn once, then every label shows a different piece of it. */}
      <svg className={s.defs} width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          {PATTERNS.map((id) => (
            <path key={id} id={id} d={liquidPath(id, ARTWORK, ARTWORK, 15)} fill="currentColor" />
          ))}
        </defs>
      </svg>
      <ul className={s.sheet} role="list">
        {sheet.labels.map(({ rider, letter, design }, i) => {
          // Without a handle, it's the name that's set huge.
          const big = rider.handle ?? rider.name
          const nickname = shownNickname(rider.name, rider.nickname)
          const type = measure(big, TRACKING)
          const cell: Record<string, string> = {}
          const cuts: Record<string, string> = {}
          for (const { name, placements } of sheet.sizes) {
            cell[`--${name}`] = area(placements[i])
            if (placements[i].cuts.length > 0) cuts[`data-${name}`] = placements[i].cuts.join(' ')
          }
          const classes = [
            s.label,
            s[design.silhouette],
            s[design.layout],
            design.solid && s.solid,
            !rider.handle && !nickname && s.plain,
            nameWidth(rider.name) > 9 && s.long,
          ]
          return (
            <li key={rider.id} className={s.cell} style={cell as CSSProperties} {...cuts}>
              <Link
                href={rider.href}
                prefetch={false}
                className={classes.filter(Boolean).join(' ')}
                // Without a color of their own, riders are printed in the page's.
                style={
                  {
                    ...(rider.color && { ...riderColorVars(rider.color), '--drawing': 'var(--rider-color)' }),
                    '--em': type.em.toFixed(3),
                    '--start': type.start.toFixed(3),
                    '--name-em': nameWidth(rider.name).toFixed(2),
                    '--word-em': Math.max(...wordsOf(rider.name).map(nameWidth)).toFixed(2),
                  } as CSSProperties
                }
              >
                {letter && (
                  <span className={s.letter} aria-hidden="true">
                    {letter}
                  </span>
                )}
                <span className={s.body}>
                  {(rider.handle || nickname) && (
                    <span className={s.who}>
                      {rider.handle && <span className={s.name}>{rider.name}</span>}
                      {nickname && <span className={s.nickname}> “{nickname}”</span>}
                    </span>
                  )}
                  <span className={s.handle}>
                    <span className={s.type}> {big}</span>
                    <span className={s.rule} style={{ '--kink': `${design.kink}%` } as CSSProperties} aria-hidden="true" />
                  </span>
                  <span className={s.face} aria-hidden="true">
                    {rider.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- already resized on upload
                      <img src={rider.avatarUrl} alt="" loading="lazy" className={s.photo} />
                    ) : rider.emoji ? (
                      <span className={s.emoji}>{rider.emoji}</span>
                    ) : (
                      <Pattern index={1 - design.pattern} crop={design.crop} />
                    )}
                  </span>
                  <span className={s.art} aria-hidden="true">
                    <Pattern index={design.pattern} crop={design.crop} />
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
        {sheet.sizes.some(({ rest }) => rest) && (
          <li
            className={s.rest}
            style={
              Object.fromEntries(
                sheet.sizes.flatMap(({ name, rest }) => [
                  [`--${name}`, rest ? area(rest) : 'auto'],
                  [`--${name}-rest`, rest ? 'block' : 'none'],
                ]),
              ) as CSSProperties
            }
            aria-hidden="true"
          >
            <LiquidPattern seed="rest" width={600} height={260} stripes={12} className={s.pattern} />
          </li>
        )}
      </ul>
    </>
  )
})
