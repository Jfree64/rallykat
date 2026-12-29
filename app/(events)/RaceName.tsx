import type { Race } from './races'
import s from './page.module.css'

/** Emoji + name; masked names get a readable label instead of a string of asterisks. */
export default function RaceName({ race, showEmoji = true }: { race: Race; showEmoji?: boolean }) {
  const emoji = showEmoji && race.emoji ? `${race.emoji} ` : ''

  if (!race.masked) return <>{`${emoji}${race.name}`}</>

  return (
    <>
      <span aria-hidden="true">{`${emoji}${race.name}`}</span>
      <span className={s.srOnly}>Secret race, name revealed one week before</span>
    </>
  )
}
