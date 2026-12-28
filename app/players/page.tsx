import type { Metadata } from 'next'
import { getRiders } from '../lib/riders'
import PlayersList from './PlayersList'
import s from './page.module.css'

// Saving a profile also refreshes this page immediately.
export const revalidate = 60

export const metadata: Metadata = {
  title: 'Players',
  description: 'Everyone who races RallyKat.',
}

export default async function PlayersPage() {
  const riders = await getRiders()
  return (
    <main className={s.page}>
      <h1 className={s.title}>Players</h1>
      <PlayersList riders={riders} />
    </main>
  )
}
