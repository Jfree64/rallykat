import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache, type ReactNode } from 'react'
import RiderAvatar from '../../components/ProfileEditor/RiderAvatar'
import { riderColorVars } from '../../components/ProfileEditor/riderColor'
import {
  PROFILE_COLUMNS,
  USERNAME_PATTERN,
  getRacingStyle,
  profileDisplayName,
  profileImageUrl,
  type Profile,
} from '../../lib/profile'
import { getPlayerStats, type SanityPlayerStats } from '../../lib/sanity'
import { createPublicClient } from '../../lib/supabase/public'
import s from './page.module.css'

// Cookie-free reads keep this page static; refresh at most once a minute
// (saving a profile also revalidates it immediately).
export const revalidate = 60

// Render each profile on first visit, then cache it (ISR).
export async function generateStaticParams() {
  return []
}

type Props = {
  params: Promise<{ username: string }>
}

function normalizeParam(raw: string): string {
  let value = raw
  try {
    value = decodeURIComponent(raw)
  } catch {
    // Malformed escape: use as-is and let validation reject it.
  }
  return value.trim().replace(/^@/, '').toLowerCase()
}

const getProfile = cache(async (username: string): Promise<Profile | null> => {
  if (!USERNAME_PATTERN.test(username)) return null
  const supabase = createPublicClient()
  if (!supabase) return null
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('username', username)
    .maybeSingle<Profile>()
  if (error) {
    // Throw so a transient outage doesn't get cached as a 404.
    throw new Error(`Failed to load profile @${username}: ${error.message}`)
  }
  return data
})

async function getRaceRecord(playerId: string | null): Promise<SanityPlayerStats | null> {
  if (!playerId) return null
  try {
    return await getPlayerStats(playerId)
  } catch (error) {
    console.error('Error fetching player stats:', error)
    return null
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username: raw } = await params
  const profile = await getProfile(normalizeParam(raw)).catch(() => null)
  if (!profile?.username) return { title: 'Profile not found' }

  const name = profileDisplayName(profile)
  const title = `${name} (@${profile.username})`
  const style = getRacingStyle(profile.racing_style)
  const description =
    profile.bio?.trim() || `${style ? `${style.label} · ` : ''}RallyKat rider @${profile.username}.`
  const avatar = profileImageUrl(profile.avatar_path)

  return {
    title,
    description,
    alternates: { canonical: `/u/${profile.username}` },
    openGraph: {
      type: 'profile',
      title,
      description,
      username: profile.username,
      url: `/u/${profile.username}`,
      images: avatar ? [{ url: avatar, width: 512, height: 512, alt: `${name}’s profile photo` }] : undefined,
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: avatar ? [avatar] : undefined,
    },
  }
}

const sinceFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function joinedDate(createdAt: string | null | undefined): string | null {
  if (!createdAt) return null
  const date = new Date(createdAt)
  return Number.isNaN(date.getTime()) ? null : sinceFormat.format(date)
}

export default async function RiderPage({ params }: Props) {
  const { username: raw } = await params
  const username = normalizeParam(raw)
  if (!USERNAME_PATTERN.test(username)) notFound()
  if (username !== raw) permanentRedirect(`/u/${username}`)

  const profile = await getProfile(username)
  if (!profile?.username) notFound()

  const record = await getRaceRecord(profile.player_id)

  const name = profileDisplayName(profile)
  const nickname = profile.nickname?.trim()
  const bio = profile.bio?.trim()
  const style = getRacingStyle(profile.racing_style)
  const avatarUrl = profileImageUrl(profile.avatar_path)
  const bikeUrl = profileImageUrl(profile.bike_path)
  const bikeName = profile.bike_name?.trim()
  const hometown = profile.hometown?.trim()
  const instagram = profile.instagram?.trim()
  const joined = joinedDate(profile.created_at)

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

  return (
    <main className={s.page} style={riderColorVars(profile.color)}>
      <article className={s.card} aria-labelledby="rider-name">
        <header className={s.hero}>
          <RiderAvatar src={avatarUrl} emoji={profile.emoji} name={name} size="xl" />
          <div className={s.identity}>
            <h1 id="rider-name" className={s.name}>
              {name}
            </h1>
            {nickname && <p className={s.nickname}>“{nickname}”</p>}
            <p className={s.handle}>@{profile.username}</p>
            {style && (
              <p className={s.style}>
                <span className={s.styleChip}>
                  {style.label}
                </span>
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

        {record && (
          <section className={s.section} aria-labelledby="rider-record">
            <h2 id="rider-record" className={s.sectionTitle}>
              Race record
            </h2>
            <dl className={s.stats}>
              <div className={s.stat}>
                <dt>Heats</dt>
                <dd>{record.appearances}</dd>
              </div>
              <div className={s.stat}>
                <dt>Wins</dt>
                <dd>{record.wins}</dd>
              </div>
              <div className={s.stat}>
                <dt>Losses</dt>
                <dd>{record.losses}</dd>
              </div>
              <div className={`${s.stat} ${s.statScore}`}>
                <dt>Most Wanted score</dt>
                <dd>{record.mwScore ?? '—'}</dd>
              </div>
            </dl>
            {record.slug && (
              <Link className={s.recordLink} href={`/players/${record.slug}`}>
                Player page
              </Link>
            )}
          </section>
        )}
      </article>
    </main>
  )
}
