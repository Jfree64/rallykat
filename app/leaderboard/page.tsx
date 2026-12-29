import type { Metadata } from 'next'
import Fit from '../components/acid/Fit'
import Liquid from '../components/acid/Liquid'
import { getRiders } from '../lib/riders'
import Lineup from './Lineup'
import s from './page.module.css'

// Saving a profile also refreshes this page immediately.
export const revalidate = 60

export const metadata: Metadata = {
  title: 'Leaderboard',
  description: 'RallyKat standings for the Most Wanted season.',
}

export default async function LeaderboardPage() {
  const ranked = (await getRiders()).filter((rider) => rider.rank)
  return (
    <main className={s.page} data-ink="yellow">
      <Fit as="h1" className={s.title} print wide={12} narrow={12}>
        Leaderboard
      </Fit>
      <div className={s.finish}>
        <h2 id="season" className={s.season}>
          Most Wanted
        </h2>
        <div className={s.flag}>
          <Liquid rows={3} amount={1.4} seed={7} />
        </div>
      </div>
      {ranked.length > 0 ? (
        <Lineup riders={ranked} labelledBy="season" />
      ) : (
        <Fit as="p" className={s.empty} wide={14}>
          No standings yet.
        </Fit>
      )}
    </main>
  )
}
