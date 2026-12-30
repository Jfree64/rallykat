import type { Metadata } from 'next'
import OrganizerGate from '../components/OrganizerGate'
import { organizerProblem } from '../lib/raceNight/server/access'
import { getMapData } from './data'
import Mapmaker from './Mapmaker'
import s from './page.module.css'

export const metadata: Metadata = {
  title: 'Mapmaker',
  description: 'See every RallyKat course in 3D, draw your own and export it as a video.',
  robots: { index: false, follow: false },
}

// Depends on who's signed in and on settings read at runtime.
export const dynamic = 'force-dynamic'

export default async function MapPage() {
  const problem = await organizerProblem()
  if (problem) {
    return (
      <main className={s.closed} data-ink="orange">
        <OrganizerGate title="Mapmaker" problem={problem} next="/map" signedOut="Sign in to use the mapmaker." />
      </main>
    )
  }
  return <Mapmaker {...await getMapData()} />
}
