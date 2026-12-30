import type { Ref } from 'react'
import Link from 'next/link'
import type { SeasonPoints } from '../../../lib/points/types.ts'
import { shownNickname } from '../../../lib/profile'
import type { Rider } from '../../../lib/riders'
import type { SanityPlayerRef } from '../../../lib/sanity'
import Fit from '../../acid/Fit'
import RiderAvatar from '../../ProfileEditor/RiderAvatar'
import { riderColorVars } from '../../ProfileEditor/riderColor'
import type { Rank } from '../geometry'
import s from './index.module.css'

const PAPER = '#ececec'

interface Props {
  /** To move focus here. */
  ref?: Ref<HTMLElement>
  player: SanityPlayerRef
  /** Their profile details. Missing if profiles couldn't be loaded. */
  rider?: Rider
  /** Their points by season, newest first. */
  seasons?: SeasonPoints[]
  stats: { appearances: number; wins: number; losses: number }
  finalRank?: Rank
  onClose: () => void
}

function Rows({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <>
      <h4 className={s.label}>{title}</h4>
      <dl className={s.rows}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

export default function PlayerInfo({ ref, player, rider, seasons = [], stats, finalRank, onClose }: Props) {
  const { name, nickname, handle, emoji, color, avatarUrl, href } = rider ?? {
    ...player,
    avatarUrl: null,
    href: `/players/${player._id}`,
  }
  const alias = shownNickname(name, nickname)
  const code = handle?.toLowerCase() === name.toLowerCase() ? null : handle
  const results: [string, number][] = [
    ['Wins', stats.wins],
    ['Losses', stats.losses],
    ['Heats', stats.appearances],
  ]
  if (finalRank) results.push(['Final Rank', finalRank])

  return (
    // Clicks on the bracket itself clear the selection.
    <section
      ref={ref}
      tabIndex={-1}
      className={s.card}
      style={riderColorVars(color || PAPER)}
      aria-label={name}
      onClick={(e) => e.stopPropagation()}
    >
      <div className={s.band}>
        <span aria-hidden="true">
          <RiderAvatar src={avatarUrl} emoji={emoji} name={name} size="sm" />
        </span>
        <div className={s.names}>
          <Fit as="h3" className={s.name} wide={5.5} narrow={7}>
            {name}
          </Fit>
          {(alias || code) && (
            <p className={s.secondary}>
              {alias && <span>“{alias}”</span>}
              {code && <span>{code}</span>}
            </p>
          )}
        </div>
        <button type="button" className={s.close} aria-label="Close player info" onClick={onClose}>
          <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <path d="M2 2l16 16M18 2L2 18" />
          </svg>
        </button>
      </div>

      <Rows title="Event Stats" rows={results} />
      {seasons.length > 0 && (
        <div className={s.seasons}>
          <Rows title="Season Points" rows={seasons.map(({ name: season, points }) => [season, points])} />
        </div>
      )}

      <Link href={href} className={s.profileLink}>
        View profile
      </Link>
    </section>
  )
}
