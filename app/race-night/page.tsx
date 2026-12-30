import OrganizerGate from '../components/OrganizerGate'
import { organizerProblem } from '../lib/raceNight/server/access'
import RaceNightApp from './RaceNightApp'

// Depends on who's signed in and on settings read at runtime.
export const dynamic = 'force-dynamic'

export default async function RaceNightPage() {
  const problem = await organizerProblem()
  // No event or rider data in the page itself: the app fetches it, and checks access again.
  if (!problem) return <RaceNightApp />

  return (
    // The offline worker opens its saved copy of the app instead when sign-in is down.
    <OrganizerGate
      title="Race night"
      problem={problem}
      next="/race-night"
      note="If a race was running on this phone, it’s still saved here and will be waiting after you sign in."
      data-race-night={problem === 'unavailable' ? 'unavailable' : 'gate'}
    />
  )
}
