import Link from 'next/link'
import type { CSSProperties } from 'react'
import Fit from '../components/acid/Fit'
import Liquid from '../components/acid/Liquid'
import { measure } from '../components/acid/fitText'
import type { Leaderboard } from '../lib/riders'
import Lineup from './Lineup'
import s from './page.module.css'

/** The first board is the current season, which has the page to itself. */
export const boardHref = (boards: Leaderboard[], key: string) => (key === boards[0]?.key ? '/leaderboard' : `/leaderboard/${encodeURIComponent(key)}`)

interface Props {
  boards: Leaderboard[]
  /** The one to show. */
  board?: Leaderboard
}

export default function Standings({ boards, board }: Props) {
  const name = board?.name ?? 'Most Wanted'
  return (
    <main className={s.page} data-ink="yellow">
      <Fit as="h1" className={s.title} print wide={12} narrow={12}>
        Leaderboard
      </Fit>
      <div className={s.finish}>
        <h2 id="season" className={s.season} style={{ '--name-em': measure(name, -0.02).em.toFixed(3) } as CSSProperties}>
          {name}
        </h2>
        <div className={s.flag}>
          <Liquid rows={3} amount={1.4} seed={7} />
        </div>
      </div>
      {boards.length > 1 && (
        <nav className={s.seasons} aria-label="Seasons">
          <ul role="list">
            {boards.map(({ key, name: label }) => (
              <li key={key}>
                <Link href={boardHref(boards, key)} className={s.seasonLink} aria-current={key === board?.key ? 'page' : undefined}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {board && board.riders.length > 0 ? (
        <Lineup riders={board.riders} labelledBy="season" />
      ) : (
        <Fit as="p" className={s.empty} wide={14}>
          No standings yet.
        </Fit>
      )}
    </main>
  )
}
