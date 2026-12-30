import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { ALL_TIME } from '../../lib/points/standings.ts'
import { getLeaderboards, type Leaderboard } from '../../lib/riders'
import Standings, { boardHref } from '../Standings'

export const revalidate = 60

// Render each board on first visit, then cache it (ISR).
export async function generateStaticParams() {
  return []
}

type Props = {
  params: Promise<{ series: string }>
}

const getBoards = cache(getLeaderboards)

function decode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value // Malformed, so it won't match anything.
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const key = decode((await params).series)
  const boards = await getBoards().catch((): Leaderboard[] => [])
  const board = boards.find((one) => one.key === key)
  if (!board) return { title: 'Leaderboard' }
  return {
    title: `${board.name} leaderboard`,
    description: key === ALL_TIME ? 'RallyKat standings for every season added up.' : `RallyKat standings for the ${board.name} season.`,
    // The current season is also at /leaderboard.
    alternates: { canonical: boardHref(boards, key) },
  }
}

export default async function SeriesLeaderboardPage({ params }: Props) {
  const key = decode((await params).series)
  const boards = await getBoards()
  const board = boards.find((one) => one.key === key)
  if (!board) notFound()
  return <Standings boards={boards} board={board} />
}
