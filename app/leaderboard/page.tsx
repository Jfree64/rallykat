import type { Metadata } from 'next'
import { cache } from 'react'
import { getLeaderboards } from '../lib/riders'
import Standings from './Standings'

// Saving a profile also refreshes this page immediately.
export const revalidate = 60

const getBoards = cache(getLeaderboards)

export async function generateMetadata(): Promise<Metadata> {
  const [current] = await getBoards().catch(() => [])
  return {
    title: 'Leaderboard',
    description: `RallyKat standings for the ${current?.name ?? 'Most Wanted'} season.`,
  }
}

/** The current season: the newest one with points. */
export default async function LeaderboardPage() {
  const boards = await getBoards()
  return <Standings boards={boards} board={boards[0]} />
}
