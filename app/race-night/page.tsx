import Link from 'next/link'
import { ACCESS_MESSAGES, organizerProblem } from '../lib/raceNight/server/access'
import RaceNightApp from './RaceNightApp'
import s from './shell.module.css'

// Depends on who's signed in and on settings read at runtime.
export const dynamic = 'force-dynamic'

export default async function RaceNightPage() {
  const problem = await organizerProblem()
  // No event or rider data in the page itself: the app fetches it, and checks access again.
  if (!problem) return <RaceNightApp />

  return (
    <section className={s.gate} aria-labelledby="gate-title">
      <h1 id="gate-title">Race night</h1>
      <p>{ACCESS_MESSAGES[problem]}</p>
      {problem === 'signed-out' && (
        <>
          <p>If a race was running on this phone, it’s still saved here and will be waiting after you sign in.</p>
          <Link className={s.main} href="/login?next=/race-night">
            Sign in
          </Link>
        </>
      )}
      {(problem === 'not-organizer' || problem === 'unverified') && <Link href="/account">Your account</Link>}
      <Link href="/">Back to events</Link>
    </section>
  )
}
