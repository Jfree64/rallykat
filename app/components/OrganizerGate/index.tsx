import Link from 'next/link'
import { ACCESS_MESSAGES, type AccessProblem } from '../../lib/raceNight/server/access'
import s from './index.module.css'

type Props = {
  title: string
  problem: AccessProblem
  /** Where to come back to after signing in. */
  next: string
  /** Shown instead of the usual message when signed out. */
  signedOut?: string
  /** More for someone who's signed out, above the button. */
  note?: string
  'data-race-night'?: string
}

/** What someone sees instead of an organizers-only page. */
export default function OrganizerGate({ title, problem, next, signedOut, note, ...rest }: Props) {
  const isSignedOut = problem === 'signed-out'
  return (
    <section className={s.gate} aria-labelledby="gate-title" {...rest}>
      <h1 id="gate-title">{title}</h1>
      <p>{(isSignedOut && signedOut) || ACCESS_MESSAGES[problem]}</p>
      {isSignedOut && (
        <>
          {note && <p>{note}</p>}
          <Link className={s.main} href={`/login?next=${next}`}>
            Sign in
          </Link>
        </>
      )}
      {(problem === 'not-organizer' || problem === 'unverified') && <Link href="/account">Your account</Link>}
      <Link href="/">Back to events</Link>
    </section>
  )
}
