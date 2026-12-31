import type { CSSProperties, ReactNode } from 'react'
import { describeGear, getBikeBuild } from '../../lib/bike'
import {
  bikeTitle, getRacingStyle, normalizeInstagram, profileDisplayName, profileImageUrl, shownNickname, type Profile,
} from '../../lib/profile'
import type { PlayerRecord } from '../../lib/sanity'
import Fit from '../acid/Fit'
import Liquid from '../acid/Liquid'
import LiquidPattern from '../acid/LiquidPattern'
import { seededRandom } from '../acid/random'
import RiderAvatar from '../ProfileEditor/RiderAvatar'
import { riderColorVars } from '../ProfileEditor/riderColor'
import BikePhoto from './BikePhoto'
import BikeSection from './BikeSection'
import ProfileActions from './ProfileActions'
import Results from './Results'
import RiderCover from './RiderCover'
import Scoreboard from './Scoreboard'
import SectionTitle from './SectionTitle'
import { Rivals, Seasons } from './Tables'
import { getHeadlineStats, getRivals } from './stats'
import s from './index.module.css'

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function formatMonth(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : monthFormat.format(date)
}

/**
 * The whole page is one ink on black: the rider's. It's the shade that's readable on black, so
 * black is always readable on it too.
 */
function riderInk(color: string | null | undefined): string {
  return (riderColorVars(color) as Record<string, string>)['--rider-ink']
}

function inkVars(ink: string): CSSProperties {
  return { '--ink': ink, '--rider-ink': ink, '--rider-color': ink } as CSSProperties
}

type Props = (
  | { profile: Profile; player: PlayerRecord | null }
  | { profile: null; player: PlayerRecord }
) & {
  /** Results exist or may exist but didn't load, which isn't the same as having none. */
  resultsFailed?: boolean
}

/**
 * A rider's page, laid out like a trading card. The front is a sheet of their color with everything
 * printed on it in black. The back is their record, in their color on black. The account's own
 * details win; the Sanity player fills the gaps and adds results.
 */
export default function RiderProfile({ profile, player, resultsFailed = false }: Props) {
  const name = profile?.display_name || player?.name || (profile ? profileDisplayName(profile) : '')
  const handle = profile?.username ? `@${profile.username}` : player?.handle
  const emoji = profile?.emoji || player?.emoji || null
  const bio = profile?.bio?.trim()
  const style = getRacingStyle(profile?.racing_style)
  const bikeUrl = profileImageUrl(profile?.bike_path)
  const bikeName = bikeTitle(profile)
  const bikeAlt = bikeName ? `${name}’s bike: ${bikeName}` : `${name}’s bike`
  const build = profile && getBikeBuild(profile)
  const gear = describeGear(profile?.gear_chainring, profile?.gear_cog)
  const hometown = profile?.hometown?.trim()
  // Never fall back here: riders must be able to take their Instagram off their own page.
  const instagram = normalizeInstagram((profile ? profile.instagram : player?.instagram) ?? '')
  const joined = formatMonth(profile?.created_at)
  const path = profile?.username ? `/u/${profile.username}` : `/players/${player?.slug ?? player?._id}`
  // What the cover repeats. Most riders have a 3-letter code, which swirls best.
  const mark = player?.handle || profile?.username || name.split(/\s/)[0]

  // Neither is worth repeating right under the name.
  const code = handle && handle !== name ? handle : null
  const alias = shownNickname(name, profile?.nickname?.trim() || player?.nickname)

  const facts = [
    hometown && { label: 'Hometown', value: hometown },
    // These move to the bike's own section when there's one.
    !build && bikeName && { label: 'Bike', value: bikeName },
    !build && gear && { label: 'Gear ratio', value: `${gear.ratio} (${gear.teeth})` },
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
  const seasons = player?.seasons ?? []
  const career = player?.careerPoints ?? null
  const rivals = getRivals(races)
  const showSeasons = seasons.length > 1 || (seasons.length === 1 && career !== null)
  const hasNoResults = races.length === 0 && seasons.length === 0 && !resultsFailed

  const ink = riderInk(profile?.color || player?.color)

  return (
    <main className={s.page} style={inkVars(ink)}>
      {/* The nav and footer are outside <main>, so they get it from the root, as with [data-ink]. */}
      <style>{`:root{--ink:${ink};--ink-on:#000;--accent:${ink}}`}</style>
      <article aria-labelledby="rider-name">
        <header className={s.front}>
          <RiderCover src={bikeUrl} alt={bikeAlt} mark={mark} className={s.cover}>
            {!bikeUrl && (
              <Liquid text={mark} rows={3.6} amount={0.9} seed={Math.ceil(seededRandom(mark)() * 500)} className={s.liquid} />
            )}
          </RiderCover>
          {bikeUrl && <BikePhoto src={bikeUrl} alt={bikeAlt} caption={bikeName} />}

          {/* Printed twice: in ink over the cover, and in black where it runs onto the sheet. */}
          <h1 id="rider-name" className={s.name}>
            <Fit className={s.onCover} print wide={11} narrow={6.5}>
              {name}
            </Fit>
            <span className={s.onSheet} aria-hidden="true">
              <Fit print wide={11} narrow={6.5}>
                {name}
              </Fit>
            </span>
          </h1>

          <div className={s.sheet}>
            <div className={s.license}>
              <RiderAvatar
                src={profileImageUrl(profile?.avatar_path)}
                emoji={emoji}
                name={name}
                size="xl"
                className={s.avatar}
              />
              {code || alias ? (
                <div className={bio ? s.identity : `${s.identity} ${s.short}`}>
                  {code && (
                    <p className={s.handle}>
                      <Fit wide={20} narrow={20}>
                        {code}
                      </Fit>
                    </p>
                  )}
                  {alias && <p className={s.nickname}>“{alias}”</p>}
                </div>
              ) : (
                !bio && <LiquidPattern seed={name} width={900} height={200} stripes={14} className={s.blank} />
              )}
              {bio && <p className={s.bio}>{bio}</p>}
              {(style || facts.length > 0) && (
                <div className={s.facts}>
                  {style && <p className={s.style}>{style.label}</p>}
                  {facts.length > 0 && (
                    <dl>
                      {facts.map((fact) => (
                        <div key={fact.label} className={s.fact}>
                          <dt>{fact.label}</dt>
                          <dd>{fact.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              )}
              <ProfileActions
                profileId={profile?.id ?? null}
                name={name}
                path={path}
                cardPath={profile?.username ? `${path}/card` : null}
              />
            </div>

            <Scoreboard stats={stats} races={races} />
          </div>
        </header>

        {build && (
          <BikeSection
            build={build}
            brand={profile.bike_brand?.trim()}
            model={profile.bike_name?.trim()}
            gear={gear}
            chainring={profile.gear_chainring}
            cog={profile.gear_cog}
          />
        )}

        {races.length > 0 && <Results races={races} />}

        {hasNoResults && (
          <section className={s.section} aria-labelledby="rider-results">
            <SectionTitle id="rider-results">Results</SectionTitle>
            <p className={s.empty}>No race results yet.</p>
          </section>
        )}

        {/* On its own, a season is already in the headline numbers. */}
        {(showSeasons || rivals.length > 0) && (
          <div className={s.tables}>
            {showSeasons && <Seasons seasons={seasons} career={career} />}
            {rivals.length > 0 && <Rivals rivals={rivals} />}
          </div>
        )}
      </article>
    </main>
  )
}
