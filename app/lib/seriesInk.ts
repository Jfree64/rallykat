import type { SanityEvent } from './sanity'

/** A [data-ink] from globals.css. */
export type Ink = 'magenta' | 'yellow' | 'red' | 'acid' | 'orange'

// Counted from the oldest series, so a new one doesn't recolor the rest.
const INKS: Ink[] = ['magenta', 'yellow', 'red', 'acid', 'orange']
const NO_SERIES: Ink = 'orange'

type Series = SanityEvent['series'] | null

/** The same key groupBySeries uses on the homepage. */
const keyOf = (series: Series | undefined) => series?._id || series?.name || null

/**
 * Each series gets its own pair of inks, the same on the homepage and on its races' pages. Other
 * pages keep their own. Give it all the events, then ask for one series, or for a group's key.
 */
export function getSeriesInks(events: Pick<SanityEvent, 'series'>[]) {
  const starts = new Map<string, number>()
  for (const { series } of events) {
    const key = keyOf(series)
    if (!key) continue
    const start = Date.parse(series!.startDate)
    starts.set(key, Number.isFinite(start) ? start : -Infinity)
  }
  // Newest first and then reversed, so series that start on the same day land where the homepage puts them.
  const newestFirst = [...starts].sort(([, a], [, b]) => (a === b ? 0 : b > a ? 1 : -1))
  const inks = new Map(newestFirst.reverse().map(([key], i) => [key, INKS[i % INKS.length]]))

  return (series: Series | string | undefined): Ink =>
    inks.get((typeof series === 'string' ? series : keyOf(series)) ?? '') ?? NO_SERIES
}
