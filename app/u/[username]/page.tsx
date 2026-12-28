import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import RiderProfile from '../../components/RiderProfile'
import {
  PROFILE_COLUMNS,
  USERNAME_PATTERN,
  getRacingStyle,
  profileDisplayName,
  profileImageUrl,
  type Profile,
} from '../../lib/profile'
import { getPlayerRecord, type PlayerRecord } from '../../lib/sanity'
import { createPublicClient } from '../../lib/supabase/public'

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

async function getRaceRecord(playerId: string | null): Promise<PlayerRecord | null> {
  if (!playerId) return null
  try {
    return await getPlayerRecord(playerId)
  } catch (error) {
    console.error('Error fetching player record:', error)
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

export default async function RiderPage({ params }: Props) {
  const { username: raw } = await params
  const username = normalizeParam(raw)
  if (!USERNAME_PATTERN.test(username)) notFound()
  if (username !== raw) permanentRedirect(`/u/${username}`)

  const profile = await getProfile(username)
  if (!profile?.username) notFound()

  const record = await getRaceRecord(profile.player_id)
  return <RiderProfile profile={profile} player={record} />
}
