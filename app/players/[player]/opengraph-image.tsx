import { CARD_SIZE, riderCard } from '../../lib/riderCard'
import { getPlayerRecord } from '../../lib/sanity'

export const size = CARD_SIZE
export const contentType = 'image/png'
export const alt = 'RallyKat rider profile'

export default async function Image({ params }: { params: Promise<{ player: string }> }) {
  const { player: slug } = await params
  const player = await getPlayerRecord(slug)
  if (!player) return new Response(null, { status: 404 })
  return riderCard({ name: player.name, handle: player.handle, color: player.color, avatarUrl: null, player })
}
