import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Fit from '../../../components/acid/Fit'
import { makeCard } from '../../../components/RiderCard/card'
import CardLinks from '../../../components/RiderCard/CardLinks'
import CardMaker from '../../../components/RiderCard/CardMaker'
import { getProfile, getRaceRecord } from '../../../lib/account'
import { CARD_SIZE } from '../../../lib/riderCard'
import a from '../../../account/page.module.css'

// Cached like the profile it belongs to. middleware.ts tidies up the username first.
export const revalidate = 60

export async function generateStaticParams() {
  return []
}

type Props = {
  params: Promise<{ username: string }>
}

async function getCard(username: string) {
  const profile = await getProfile(username)
  if (!profile?.username) return null
  const { player, failed } = await getRaceRecord(profile)
  return { profile, card: makeCard({ ...profile, username: profile.username }, player), failed }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await getCard((await params).username).catch(() => null)
  if (!found) return { title: 'Profile not found' }
  const title = `${found.card.name}’s rider card`
  const description = `See ${found.card.name}’s RallyKat rider card, and save it for Instagram.`
  const url = `/u/${found.card.username}/card`
  return {
    title,
    description,
    alternates: { canonical: url },
    // The foil needs a graphics card, so link previews show the profile's image.
    openGraph: { title, description, url, images: [{ url: `/u/${found.card.username}/opengraph-image`, ...CARD_SIZE }] },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function CardPage({ params }: Props) {
  const found = await getCard((await params).username)
  if (!found) notFound()
  const { profile, card, failed } = found

  return (
    // Black and white, so the only color is the rider's own.
    <main className={a.page} data-ink="paper">
      <header className={a.header}>
        <Fit as="h1" className={a.title} print wide={11} narrow={11}>
          Rider card
        </Fit>
        <CardLinks profileId={profile.id} username={card.username} />
      </header>
      <CardMaker card={card} profileId={profile.id} hasNumber={Boolean(profile.race_number)} resultsFailed={failed} />
    </main>
  )
}
