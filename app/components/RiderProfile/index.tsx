import Link from 'next/link'
import { type ReactNode } from 'react'
import { getRacingStyle, normalizeInstagram, profileDisplayName, profileImageUrl, type Profile } from '../../lib/profile'
import type { PlayerRecord, RaceResult } from '../../lib/sanity'
import RiderAvatar from '../ProfileEditor/RiderAvatar'
import { riderColorVars } from '../ProfileEditor/riderColor'
import BikePhoto from './BikePhoto'
import ProfileActions from './ProfileActions'
import RiderCover, { initials } from './RiderCover'
import { getHeadlineStats, getRivals, getSeasons, groupBySeries, ordinalSuffix } from './stats'
import s from './index.module.css'

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })

function formatWith(format: Intl.DateTimeFormat, value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : format.format(date)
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
  const bikeName = profile?.bike_name?.trim() || null
  const bikeAlt = bikeName ? `${name}’s bike: ${bikeName}` : `${name}’s bike`
  const hometown = profile?.hometown?.trim()
  // Never fall back here: riders must be able to take their Instagram off their own page.
  const instagram = normalizeInstagram((profile ? profile.instagram : player?.instagram) ?? '')
  const joined = formatWith(monthFormat, profile?.created_at)
  const path = profile?.username ? `/u/${profile.username}` : `/players/${player?.slug ?? player?._id}`

  const facts = [
    hometown && { label: 'Hometown', value: hometown },
    bikeName && { label: 'Bike', value: bikeName },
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
    joined && { label: 'Joined', value: joined },
  ].filter(Boolean) as { label: string; value: ReactNode }[]

  const races = player?.races ?? []
  const stats = getHeadlineStats(player)
  const seasons = getSeasons(player)
  const rivals = getRivals(races)
  // One season is already in the headline numbers.
  const hasAside = seasons.length > 1 || rivals.length > 0
  // A linked player that failed to load isn't the same as having no results.
  const failedToLoad = !player && Boolean(profile?.player_id)
  const hasNoResults = races.length === 0 && seasons.length === 0 && !failedToLoad

  return (
    <main className={s.page} style={riderColorVars(profile?.color || player?.color)}>
      <article aria-labelledby="rider-name">
        <RiderCover src={bikeUrl} alt={bikeAlt} mark={player?.handle || initials(name)} className={s.cover} />

        <header className={s.header}>
          <div className={s.topRow}>
            <RiderAvatar
              src={profileImageUrl(profile?.avatar_path)}
              emoji={emoji}
              name={name}
              size="xl"
              className={s.avatar}
            />
            <ProfileActions profileId={profile?.id ?? null} name={name} path={path} />
          </div>
          {bikeUrl && <BikePhoto src={bikeUrl} alt={bikeAlt} caption={bikeName} />}

          <h1 id="rider-name" className={name.length > 22 ? `${s.name} ${s.longName}` : s.name}>
            {name}
          </h1>
          <div className={s.subtitle}>
            {nickname && nickname.toLowerCase() !== name.toLowerCase() && (
              <p className={s.nickname}>“{nickname}”</p>
            )}
            {handle && handle !== name && <p className={s.handle}>{handle}</p>}
            {style && <p className={s.styleChip}>{style.label}</p>}
          </div>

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
        </header>

        {stats.length > 0 && (
          <section className={s.statsSection} aria-label="Career stats">
            <dl className={s.stats}>
              {stats.map((stat) => (
                <div key={stat.label} className={stat.primary ? `${s.stat} ${s.primary}` : s.stat}>
                  <dt>{stat.label}</dt>
                  <dd>
                    <span className={s.statValue}>
                      {stat.value}
                      {stat.suffix && <span className={s.statSuffix}>{stat.suffix}</span>}
                    </span>
                    <span className={s.statNote}>{stat.note}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <div className={races.length > 0 && hasAside ? `${s.body} ${s.split}` : s.body}>
          {races.length > 0 && (
            <section aria-labelledby="rider-results">
              <h2 id="rider-results" className={s.sectionTitle}>
                Results
              </h2>
              {groupBySeries(races).map(({ series, races: group }, i) => (
                <div key={series ?? ''} className={s.series}>
                  {series && <h3 className={s.seriesName}>{series}</h3>}
                  <ul className={s.races}>
                    {group.map((race, j) => (
                      <Race key={race._id} race={race} defaultOpen={i === 0 && j === 0} />
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}

          {hasNoResults && (
            <section aria-labelledby="rider-results">
              <h2 id="rider-results" className={s.sectionTitle}>
                Results
              </h2>
              <p className={s.empty}>No race results yet.</p>
            </section>
          )}

          {hasAside && (
            <div className={s.aside}>
              {seasons.length > 1 && (
                <section aria-labelledby="rider-seasons">
                  <h2 id="rider-seasons" className={s.sectionTitle}>
                    Seasons
                  </h2>
                  <dl className={s.table}>
                    {seasons.map((season) => (
                      <div key={season.name} className={s.tableRow}>
                        <dt>
                          {season.name}
                          {season.rank && (
                            <span className={s.tableNote}>
                              {season.rank}
                              {ordinalSuffix(season.rank)} place
                            </span>
                          )}
                        </dt>
                        <dd>
                          {season.points}
                          <span className={s.unit}> pts</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
              {rivals.length > 0 && (
                <section aria-labelledby="rider-rivals">
                  <h2 id="rider-rivals" className={s.sectionTitle}>
                    Head to head
                  </h2>
                  <dl className={s.table}>
                    {rivals.map((rival) => (
                      <div key={rival._id} className={s.tableRow}>
                        <dt>
                          <Link className={s.rowLink} href={`/players/${rival.slug ?? rival._id}`} prefetch={false}>
                            {rival.name}
                          </Link>
                        </dt>
                        <dd>
                          <Tally wins={rival.wins} losses={rival.losses} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </div>
          )}
        </div>
      </article>
    </main>
  )
}

function Tally({ wins, losses }: { wins: number; losses: number }) {
  return (
    <>
      <span aria-hidden="true">
        {wins}–{losses}
      </span>
      <span className={s.srOnly}>
        {wins} won, {losses} lost
      </span>
    </>
  )
}

const PLACE = /^(\d)(st|nd|rd)$/

function Result({ race }: { race: RaceResult }) {
  if (!race.result) return <span className={s.result} aria-hidden="true">–</span>
  const place = race.result.match(PLACE)
  return (
    <span className={[s.result, race.podium && s.podium, race.result === '1st' && s.winner].filter(Boolean).join(' ')}>
      {place ? (
        <span className={s.place}>
          {place[1]}
          <span className={s.placeSuffix}>{place[2]}</span>
        </span>
      ) : (
        race.result
      )}
    </span>
  )
}

function Race({ race, defaultOpen }: { race: RaceResult; defaultOpen: boolean }) {
  const date = formatWith(dayFormat, race.date)
  const wins = race.heats.filter((heat) => heat.won).length
  return (
    <li>
      {/* <details> works before (and without) JavaScript, and find-in-page opens it. */}
      <details className={s.race} open={defaultOpen}>
        <summary className={s.raceSummary}>
          <Result race={race} />
          <span className={s.raceTitle}>
            <span className={s.raceName}>{race.name}</span>
            {date && <span className={s.raceDate}>{date}</span>}
          </span>
          <span className={s.record}>
            <Tally wins={wins} losses={race.heats.length - wins} />
          </span>
          <svg className={s.chevron} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>
        <div className={s.raceDetail}>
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
                      <Link className={s.rowLink} href={`/players/${opponent.slug ?? opponent._id}`} prefetch={false}>
                        {opponent.name}
                      </Link>
                    </span>
                  ))}
                </span>
                <span className={heat.won ? s.won : s.lost}>{heat.won ? 'Won' : 'Lost'}</span>
              </li>
            ))}
          </ul>
          {race.slug && (
            <Link className={s.eventLink} href={`/events/${race.slug}`} prefetch={false}>
              Bracket and course
              <span className={s.srOnly}> for {race.name}</span>
            </Link>
          )}
        </div>
      </details>
    </li>
  )
}
