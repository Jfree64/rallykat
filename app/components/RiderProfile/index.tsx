import Link from 'next/link'
import { type ReactNode } from 'react'
import { getRacingStyle, normalizeInstagram, profileDisplayName, profileImageUrl, type Profile } from '../../lib/profile'
import type { PlayerRecord, RaceResult } from '../../lib/sanity'
import RiderAvatar from '../ProfileEditor/RiderAvatar'
import { riderColorVars } from '../ProfileEditor/riderColor'
import s from './index.module.css'

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })

function formatWith(format: Intl.DateTimeFormat, value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : format.format(date)
}

function ordinal(n: number): string {
  const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th', zero: 'th', many: 'th' }
  return `${n}${suffix[new Intl.PluralRules('en-US', { type: 'ordinal' }).select(n)]}`
}

type Props = { profile: Profile; player: PlayerRecord | null } | { profile: null; player: PlayerRecord }

/** A rider's page. The account's own details win; the Sanity player fills the gaps and adds results. */
export default function RiderProfile({ profile, player }: Props) {
  const name = profile?.display_name || player?.name || (profile ? profileDisplayName(profile) : '')
  const nickname = profile?.nickname?.trim() || player?.nickname?.trim()
  const handle = profile?.username ? `@${profile.username}` : player?.handle
  const emoji = profile?.emoji || player?.emoji || null
  const bio = profile?.bio?.trim()
  const style = getRacingStyle(profile?.racing_style)
  const bikeUrl = profileImageUrl(profile?.bike_path)
  const bikeName = profile?.bike_name?.trim()
  const hometown = profile?.hometown?.trim()
  // Never fall back here: riders must be able to take their Instagram off their own page.
  const instagram = normalizeInstagram((profile ? profile.instagram : player?.instagram) ?? '')
  const joined = formatWith(monthFormat, profile?.created_at)

  const facts = [
    hometown && { label: 'Hometown', value: hometown },
    joined && { label: 'Joined', value: joined },
    instagram && {
      label: 'Instagram',
      value: (
        <a
          className={s.factLink}
          href={`https://instagram.com/${encodeURIComponent(instagram)}`}
          target="_blank"
          rel="noopener noreferrer me"
        >
          @{instagram}
          <span className={s.srOnly}> (opens in a new tab)</span>
        </a>
      ),
    },
  ].filter(Boolean) as { label: string; value: ReactNode }[]

  const races = player?.races ?? []
  const points = [
    { label: 'Most Wanted', value: player?.mwScore, rank: player?.mwRank },
    { label: 'Empire Fall', value: player?.efScore },
    { label: 'Season 1', value: player?.score },
  ].filter((season) => season.value)

  return (
    <main className={s.page} style={riderColorVars(profile?.color || player?.color)}>
      <article className={s.card} aria-labelledby="rider-name">
        <header className={s.hero}>
          <RiderAvatar src={profileImageUrl(profile?.avatar_path)} emoji={emoji} name={name} size="xl" />
          <div className={s.identity}>
            <h1 id="rider-name" className={s.name}>
              {name}
            </h1>
            {nickname && nickname.toLowerCase() !== name.toLowerCase() && (
              <p className={s.nickname}>“{nickname}”</p>
            )}
            {handle && <p className={s.handle}>{handle}</p>}
            {style && (
              <p className={s.style}>
                <span className={s.styleChip}>{style.label}</span>
              </p>
            )}
          </div>
        </header>

        {bio && <p className={s.bio}>{bio}</p>}

        {facts.length > 0 && (
          <dl className={s.facts}>
            {facts.map((fact) => (
              <div key={fact.label} className={s.fact}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {(bikeUrl || bikeName) && (
          <section className={s.section} aria-labelledby="rider-bike">
            <h2 id="rider-bike" className={s.sectionTitle}>
              Bike
            </h2>
            <figure className={s.bike}>
              {bikeUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- already resized on upload
                <img
                  className={s.bikePhoto}
                  src={bikeUrl}
                  alt={bikeName ? `${name}’s bike: ${bikeName}` : `${name}’s bike`}
                  loading="lazy"
                />
              )}
              {bikeName && <figcaption className={s.bikeName}>{bikeName}</figcaption>}
            </figure>
          </section>
        )}

        {points.length > 0 && (
          <section className={s.section} aria-labelledby="rider-points">
            <h2 id="rider-points" className={s.sectionTitle}>
              Season scores
            </h2>
            <dl className={s.points}>
              {points.map((season) => (
                <div key={season.label} className={season.rank ? `${s.stat} ${s.statScore}` : s.stat}>
                  <dt>{season.label}</dt>
                  <dd>
                    {season.value}
                    {season.rank && <span className={s.rank}>{ordinal(season.rank)} place</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {player && races.length > 0 && (
          <section className={s.section} aria-labelledby="rider-races">
            <h2 id="rider-races" className={s.sectionTitle}>
              Race history
            </h2>
            <dl className={s.stats}>
              <div className={s.stat}>
                <dt>Heats</dt>
                <dd>{player.wins + player.losses}</dd>
              </div>
              <div className={s.stat}>
                <dt>Wins</dt>
                <dd>{player.wins}</dd>
              </div>
              <div className={s.stat}>
                <dt>Losses</dt>
                <dd>{player.losses}</dd>
              </div>
            </dl>
            <ol className={s.races}>
              {races.map((race) => (
                <Race key={race._id} race={race} />
              ))}
            </ol>
          </section>
        )}
      </article>
    </main>
  )
}

const PODIUM = ['1st', '2nd', '3rd']

function Race({ race }: { race: RaceResult }) {
  const meta = [formatWith(dayFormat, race.date), race.series].filter(Boolean).join(' · ')
  return (
    <li>
      <div className={s.raceHeader}>
        <div>
          <h3 className={s.raceName}>
            {race.slug ? <Link href={`/events/${race.slug}`}>{race.name}</Link> : race.name}
          </h3>
          {meta && <p className={s.raceMeta}>{meta}</p>}
        </div>
        {race.result && (
          <span className={PODIUM.includes(race.result) ? `${s.result} ${s.podium}` : s.result}>{race.result}</span>
        )}
      </div>
      <ul className={s.heats}>
        {race.heats.map((heat, i) => (
          <li key={i} className={s.heat}>
            <span className={s.heatRound}>
              {heat.label}
              {heat.redemption && <span className={s.redemption}>Redemption</span>}
            </span>
            <span className={s.opponents}>
              {heat.opponents.length > 0 && 'vs '}
              {heat.opponents.map((opponent, j) => (
                <span key={opponent._id}>
                  {j > 0 && ', '}
                  <Link href={`/players/${opponent.slug ?? opponent._id}`}>{opponent.name}</Link>
                </span>
              ))}
            </span>
            <span className={heat.won ? s.won : s.lost}>{heat.won ? 'Won' : 'Lost'}</span>
          </li>
        ))}
      </ul>
    </li>
  )
}
