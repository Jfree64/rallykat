import { getProfile, getRaceRecord } from '../../lib/account'
import { profileDisplayName, profileImageUrl } from '../../lib/profile'
import { CARD_SIZE, riderCard } from '../../lib/riderCard'

export const size = CARD_SIZE
export const contentType = 'image/png'
export const alt = 'RallyKat rider profile'

export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  const profile = await getProfile(username)
  if (!profile?.username) return new Response(null, { status: 404 })
  const { player } = await getRaceRecord(profile)
  return riderCard({
    name: profile.display_name || player?.name || profileDisplayName(profile),
    handle: `@${profile.username}`,
    color: profile.color || player?.color || null,
    avatarUrl: profileImageUrl(profile.avatar_path),
    bikeUrl: profileImageUrl(profile.bike_path),
    player,
  })
}
