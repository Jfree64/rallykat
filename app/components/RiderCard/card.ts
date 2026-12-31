import { initials } from '../RiderProfile/RiderCover'
import { riderColorVars } from '../ProfileEditor/riderColor'
import { getBestTimes, getHeadlineStats } from '../RiderProfile/stats'
import { describeGear, getBikeBuild, type BikeBuild } from '../../lib/bike'
import { bikeTitle, getRacingStyle, profileDisplayName, profileImageUrl, type Profile } from '../../lib/profile'
import { formatMs } from '../../lib/raceNight/timing'
import type { PlayerRecord } from '../../lib/sanity'

/** Everything printed on a rider's card, worked out on the server. */
export interface Card {
  username: string
  name: string
  /** What the corners say: their number, or their initials until they pick one. */
  corner: string
  emoji: string | null
  /** Readable on black, and black is readable on it. */
  ink: string
  /** Decides the pattern engraved in the foil, so every rider's shines differently. */
  seed: string
  avatarUrl: string | null
  build: BikeBuild | null
  style: string | null
  facts: Fact[]
  lead: { label: string; value: string }
  numbers: { label: string; value: string; note: string | null }[]
  /** Won or lost, for every heat of every race, oldest first. */
  heats: boolean[][]
  /** Newest first. The result is a place, how far they got, or heats won and lost. */
  races: { name: string; result: string }[]
}

export interface Fact {
  label: string
  value: string
}

const MAX_NUMBERS = 6
const MAX_FACTS = 3

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })

export function makeCard(profile: Profile & { username: string }, player: PlayerRecord | null): Card {
  const name = profile.display_name || player?.name || profileDisplayName(profile)
  const emoji = profile.emoji || player?.emoji || null
  const gear = describeGear(profile.gear_chainring, profile.gear_cog)
  const bike = bikeTitle(profile)
  const hometown = profile.hometown?.trim()
  const races = player?.races ?? []
  const [lead, ...rest] = getHeadlineStats(player)
  const joined = new Date(profile.created_at)

  const facts = [
    hometown && { label: 'Hometown', value: hometown },
    bike && { label: 'Bike', value: bike },
    gear && { label: 'Gear', value: gear.teeth },
  ].filter((fact) => !!fact)

  const numbers = [
    ...getBestTimes(races).map(({ label, ms, race }) => ({ label, value: formatMs(ms), note: race })),
    ...rest.map(({ label, value, suffix, note }) => ({ label, value: `${value}${suffix ?? ''}`, note: note ?? null })),
  ].slice(0, MAX_NUMBERS)

  return {
    username: profile.username,
    name,
    corner: profile.race_number || initials(name) || 'RK',
    emoji,
    ink: (riderColorVars(profile.color || player?.color) as Record<string, string>)['--rider-ink'],
    seed: player?.handle || profile.username,
    avatarUrl: profileImageUrl(profile.avatar_path),
    build: getBikeBuild(profile),
    style: getRacingStyle(profile.racing_style)?.label ?? null,
    facts: facts.slice(0, MAX_FACTS),
    lead: lead
      ? { label: lead.note ?? lead.label, value: `${lead.value}${lead.suffix ?? ''}${lead.unit ? ` ${lead.unit}` : ''}` }
      : { label: Number.isNaN(joined.getTime()) ? 'RallyKat' : `Joined ${monthFormat.format(joined)}`, value: 'Rookie' },
    numbers,
    heats: races.map((race) => race.heats.map((heat) => heat.won)).reverse(),
    races: races.map((race) => ({
      name: race.name,
      result: race.result ?? `${race.heats.filter((heat) => heat.won).length}–${race.heats.filter((heat) => !heat.won).length}`,
    })),
  }
}
