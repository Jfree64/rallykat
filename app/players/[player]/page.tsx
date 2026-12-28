import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import RiderProfile from '../../components/RiderProfile'
import { accountHref, getLinkedUsername } from '../../lib/riders'
import { getPlayerRecord } from '../../lib/sanity'

export const revalidate = 60

// Render each player on first visit, then cache the page (ISR).
export async function generateStaticParams() {
  return []
}

type Props = {
  params: Promise<{ player: string }>
}

const getPlayer = cache(getPlayerRecord)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { player: slug } = await params
  const player = await getPlayer(slug).catch(() => null)
  if (!player) return { title: 'Profile not found' }
  return {
    title: player.name,
    description: `${player.name}’s RallyKat results and race history.`,
    alternates: { canonical: `/players/${player.slug ?? player._id}` },
  }
}

export default async function PlayerPage({ params }: Props) {
  const { player: slug } = await params
  const player = await getPlayer(slug)
  if (!player) notFound()

  // Riders with an account have one page: their own profile, which includes these results.
  const username = await getLinkedUsername(player._id).catch((error) => {
    console.error(error)
    return null
  })
  if (username) redirect(accountHref(username))

  return <RiderProfile profile={null} player={player} />
}
