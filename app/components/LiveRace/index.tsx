import { eventStartsAt } from '../../(events)/races'
import { shownResults } from '../../lib/raceNight/live'
import LiveRefresh from './LiveRefresh'

type Props = {
  event: { date?: string | null; slug?: { current?: string | null } | null; heats?: Parameters<typeof shownResults>[0] }
}

/** Keeps an event page up to date while its race is on. Draws nothing. */
export default function LiveRace({ event }: Props) {
  const slug = event.slug?.current
  const startsAt = eventStartsAt(event.date ?? undefined)
  if (!slug || startsAt === null) return null
  return <LiveRefresh slug={slug} startsAt={startsAt} shown={shownResults(event.heats)} />
}
