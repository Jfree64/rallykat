import type { Metadata } from 'next'
import Fit from '../components/acid/Fit'
import { getRiders, type Rider } from '../lib/riders'
import PlayersList from './PlayersList'
import s from './page.module.css'

// Saving a profile also refreshes this page immediately.
export const revalidate = 60

export const metadata: Metadata = {
  title: 'Players',
  description: 'Everyone who races RallyKat.',
}

// A directory, so by name. Accounts without a name show their @username: sort those by the letter.
const sortName = (rider: Rider) => rider.name.replace(/^@/, '')

export default async function PlayersPage() {
  const riders = (await getRiders()).sort((a, b) => sortName(a).localeCompare(sortName(b), 'en'))
  return (
    <main className={s.page} data-ink="acid">
      <Fit as="h1" className={s.title} print>
        Players
      </Fit>
      <PlayersList riders={riders} />
    </main>
  )
}
