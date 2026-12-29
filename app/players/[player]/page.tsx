import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import RiderProfile from '../../components/RiderProfile'
import { describeRecord } from '../../components/RiderProfile/stats'
import { getPlayerOwner } from '../../lib/playerLink'
import { accountHref, playerHref } from '../../lib/riders'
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
  const title = player.name
  const description = describeRecord(player) ?? `${player.name}’s RallyKat rider page.`
  const url = playerHref(player)
  // The preview image comes from ./opengraph-image.
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: 'profile', title, description, url },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function PlayerPage({ params }: Props) {
  const { player: slug } = await params
  const player = await getPlayer(slug)
  if (!player) notFound()

  // Riders with an account have one page: their own profile, which includes these results.
  const owner = await getPlayerOwner(player).catch((error) => {
    console.error(error)
    return null
  })
  if (owner) redirect(accountHref(owner.username))

  return <RiderProfile profile={null} player={player} />
}
