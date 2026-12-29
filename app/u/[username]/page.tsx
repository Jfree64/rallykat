import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import RiderProfile from '../../components/RiderProfile'
import { describeRecord } from '../../components/RiderProfile/stats'
import { getProfile, getRaceRecord } from '../../lib/account'
import { USERNAME_PATTERN, getRacingStyle, profileDisplayName } from '../../lib/profile'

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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username: raw } = await params
  const profile = await getProfile(normalizeParam(raw)).catch(() => null)
  if (!profile?.username) return { title: 'Profile not found' }

  const { player: record } = await getRaceRecord(profile)
  const name = profile.display_name || record?.name || profileDisplayName(profile)
  const title = `${name} (@${profile.username})`
  const style = getRacingStyle(profile.racing_style)
  const description =
    profile.bio?.trim() ||
    describeRecord(record) ||
    `${style ? `${style.label} · ` : ''}RallyKat rider @${profile.username}.`

  // The preview image comes from ./opengraph-image.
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
    },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function RiderPage({ params }: Props) {
  const { username: raw } = await params
  const username = normalizeParam(raw)
  if (!USERNAME_PATTERN.test(username)) notFound()
  if (username !== raw) permanentRedirect(`/u/${username}`)

  const profile = await getProfile(username)
  if (!profile?.username) notFound()

  const { player, failed } = await getRaceRecord(profile)
  return <RiderProfile profile={profile} player={player} resultsFailed={failed} />
}
