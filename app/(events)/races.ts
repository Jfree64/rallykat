import type { SanityEvent, SanityFlyer } from '../lib/sanity'

// Pure helpers shared by the server page and its client islands.

const DAY_MS = 24 * 60 * 60 * 1000

// After a race starts it stays "next" (shown as live) for this long.
export const LIVE_WINDOW_MS = 4 * 60 * 60 * 1000

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const COUNTDOWN_PLACEHOLDER = '--:--:--:--'

/** Serializable race data handed to client components. */
export interface Race {
  id: string
  href: string | null
  /** Already masked with `*` when the race is more than a week out. */
  name: string
  masked: boolean
  emoji: string | null
  series: string | null
  dateLabel: string
  dateTime: string | null
  /** Epoch ms, or null when the event has no valid date. */
  startsAt: number | null
  /** Left out while the race is masked, since the flyer gives the name away. */
  flyer: SanityFlyer | null
}

export interface SeriesGroup {
  key: string
  name: string
  races: Race[]
}

// Created on first use: 'shortOffset' throws in older browsers, and this module is also
// bundled for the client islands (which never call newYorkOffset).
let nyOffsetFormat: Intl.DateTimeFormat | null | undefined

// New York's UTC offset on a calendar date, e.g. "-04:00" in summer and "-05:00" in winter.
// Sampled at noon UTC, which matches 8 PM local even on DST switch days (they switch at 2 AM).
function newYorkOffset(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const probe = new Date(Date.UTC(year, month - 1, day, 12))
  if (Number.isNaN(probe.getTime())) return '-05:00'
  if (nyOffsetFormat === undefined) {
    try {
      nyOffsetFormat = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        timeZoneName: 'shortOffset',
      })
    } catch {
      nyOffsetFormat = null
    }
  }
  if (!nyOffsetFormat) return '-05:00'
  const name = nyOffsetFormat.formatToParts(probe).find((p) => p.type === 'timeZoneName')?.value
  const match = name?.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/)
  if (!match) return '-05:00'
  return `${match[1]}${match[2].padStart(2, '0')}:${match[3] ?? '00'}`
}

// Races start at 8 PM New York time.
const eventDateTime = (date: string | undefined) =>
  date ? `${date}T20:00:00${newYorkOffset(date)}` : null

export function eventStartsAt(date: string | undefined): number | null {
  const iso = eventDateTime(date)
  const time = iso ? Date.parse(iso) : NaN
  return Number.isFinite(time) ? time : null
}

// Formats the calendar date as entered in Sanity ("Wed Nov 12"), independent of the
// server's or visitor's time zone.
export function formatEventDate(date: string | undefined): string {
  const [year, month, day] = (date ?? '').split('-').map(Number)
  if (!year || !month || !day) return 'TBA'
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return `${DAYS[weekday]} ${MONTHS[month - 1]} ${String(day).padStart(2, '0')}`
}

export const isMoreThanWeekAway = (startsAt: number, now: number) => (startsAt - now) / DAY_MS > 7

export const maskName = (name: string) => name.replace(/[a-zA-Z0-9]/g, '*')

export function countdownParts(ms: number): [string, string, string, string] {
  const diff = Math.max(0, ms)
  const days = Math.floor(diff / DAY_MS)
  const hours = Math.floor((diff % DAY_MS) / (1000 * 60 * 60))
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
  const seconds = Math.floor((diff % (1000 * 60)) / 1000)
  return [days, hours, minutes, seconds].map((n) => String(n).padStart(2, '0')) as [
    string,
    string,
    string,
    string,
  ]
}

/** DD:HH:MM:SS, or 00:00:00:00 once the race has started. */
export const formatCountdown = (ms: number) => countdownParts(ms).join(':')

export function toRace(event: SanityEvent, now: number): Race {
  const startsAt = eventStartsAt(event.date)
  const masked = startsAt !== null && isMoreThanWeekAway(startsAt, now)
  const slug = event.slug?.current
  return {
    id: event._id,
    href: slug && !masked ? `/events/${slug}` : null,
    // Masked (name and link) on the server so hidden races never reach the browser.
    name: masked ? maskName(event.name ?? '') : (event.name ?? ''),
    masked,
    emoji: event.emoji || null,
    series: event.series?.name || null,
    dateLabel: formatEventDate(event.date),
    dateTime: eventDateTime(event.date),
    startsAt,
    flyer: masked ? null : (event.flyer ?? null),
  }
}

export const isPast = (race: Race, now: number) => race.startsAt !== null && race.startsAt < now

/** The race that is live (started within LIVE_WINDOW_MS) or next up. `races` must be sorted. */
export function pickNextRace(races: Race[], now: number): Race | null {
  return races.find((race) => race.startsAt !== null && race.startsAt + LIVE_WINDOW_MS > now) ?? null
}

const OTHER = 'other'

// Series ordered by start date (newest first), with unassigned events last.
export function groupBySeries(events: SanityEvent[], now: number): SeriesGroup[] {
  const groups = new Map<string, SeriesGroup & { startDate: number }>()

  for (const event of events) {
    const named = Boolean(event.series?.name)
    const key = named ? event.series!._id || event.series!.name : OTHER
    let group = groups.get(key)
    if (!group) {
      const startDate = named ? Date.parse(event.series!.startDate) : NaN
      group = {
        key,
        name: named ? event.series!.name : 'Other Events',
        startDate: Number.isFinite(startDate) ? startDate : -Infinity,
        races: [],
      }
      groups.set(key, group)
    }
    group.races.push(toRace(event, now))
  }

  const sorted = [...groups.values()]
    .filter((group) => group.key !== OTHER)
    .sort((a, b) => (a.startDate === b.startDate ? 0 : b.startDate > a.startDate ? 1 : -1))
  const other = groups.get(OTHER)

  return (other ? [...sorted, other] : sorted).map(({ key, name, races }) => ({ key, name, races }))
}
