import type { PlayerRecord, RaceResult } from '../../lib/sanity'

export function ordinalSuffix(n: number): string {
  const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th', zero: 'th', many: 'th' }
  return suffix[new Intl.PluralRules('en-US', { type: 'ordinal' }).select(n)]
}

export type Stat = {
  label: string
  value: number
  /** Small text attached to the number: "st", "%". */
  suffix?: string
  /** What the number refers to: a season, or how many heats. */
  note?: string
  /** What to count it in when it's the biggest number on the page: "13 pts". */
  unit?: string
}

/**
 * The headline numbers, most important first. Zeros are left out, whether they're real or there's
 * no data. Only heat wins can be one, because its marks still show every heat.
 */
export function getHeadlineStats(player: PlayerRecord | null): Stat[] {
  if (!player) return []
  const stats: Stat[] = []
  const [latest] = player.seasons
  if (latest?.rank) {
    stats.push({ label: 'Rank', value: latest.rank, suffix: ordinalSuffix(latest.rank), note: latest.name })
  }
  if (latest) {
    // Next to a rank, the season is already named.
    stats.push({ label: 'Points', value: latest.points, note: latest.rank ? undefined : latest.name, unit: latest.points === 1 ? 'pt' : 'pts' })
  }
  // Nobody's first number should be a zero, and showing up counts.
  if (!latest && player.wins === 0 && player.races.length > 0) {
    stats.push({ label: 'Races', value: player.races.length, note: player.races[0].series ?? undefined, unit: player.races.length === 1 ? 'race' : 'races' })
  }

  const heats = player.wins + player.losses
  if (heats > 0) {
    stats.push({ label: 'Heat wins', value: player.wins, note: `of ${heats}`, unit: player.wins === 1 ? 'win' : 'wins' })
  }
  if (player.wins > 0) {
    stats.push({ label: 'Win rate', value: Math.round((player.wins / heats) * 100), suffix: '%' })
  }
  const podiums = player.races.filter((race) => race.podium).length
  if (podiums > 0) {
    // Some events have no final recorded, so they can't count for or against.
    const complete = player.races.every((race) => race.result)
    stats.push({
      label: 'Podiums',
      value: podiums,
      note: complete ? `of ${player.races.length} ${player.races.length === 1 ? 'race' : 'races'}` : undefined,
    })
  }
  return stats
}

export type BestTime = { label: string; ms: number; race: string }

/** Their fastest lap, and their fastest heat from start to finish. Courses differ, so each names its race. */
export function getBestTimes(races: Pick<RaceResult, 'name' | 'heats'>[]): BestTime[] {
  const fastest = (label: string, pick: (heat: RaceResult['heats'][number]) => number[]) =>
    races
      .flatMap((race) => race.heats.flatMap(pick).map((ms) => ({ label, ms, race: race.name })))
      .reduce<BestTime | null>((best, time) => (best && best.ms <= time.ms ? best : time), null)

  const lap = fastest('Fastest lap', (heat) => heat.laps)
  const heat = fastest('Fastest heat', (heat) => (heat.totalMs ? [heat.totalMs] : []))
  // With heats of one lap they're the same time twice.
  return [lap, heat !== null && heat.ms !== lap?.ms ? heat : null].filter((time) => time !== null)
}

/** One line for link previews, e.g. "1st in Most Wanted · 27 points · 12 heat wins". */
export function describeRecord(player: PlayerRecord | null): string | null {
  if (!player) return null
  const [latest] = player.seasons
  const parts = [
    latest?.rank && `${latest.rank}${ordinalSuffix(latest.rank)} in ${latest.name}`,
    latest && `${latest.points} ${latest.points === 1 ? 'point' : 'points'}${latest.rank ? '' : ` in ${latest.name}`}`,
    player.wins > 0 && `${player.wins} heat ${player.wins === 1 ? 'win' : 'wins'}`,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}

export type RaceGroup = { series: string | null; races: RaceResult[] }

/** Races arrive newest first; keep that order and start a group for each series. */
export function groupBySeries(races: RaceResult[]): RaceGroup[] {
  const groups = new Map<string | null, RaceResult[]>()
  for (const race of races) {
    const group = groups.get(race.series)
    if (group) group.push(race)
    else groups.set(race.series, [race])
  }
  return [...groups].map(([series, grouped]) => ({ series, races: grouped }))
}

export type Rival = { _id: string; name: string; slug: string | null; wins: number; losses: number }

/** Opponents met more than once, most-raced first. */
export function getRivals(races: RaceResult[], limit = 3): Rival[] {
  const rivals = new Map<string, Rival>()
  for (const heat of races.flatMap((race) => race.heats)) {
    // Only the winner beats anyone: a three-rider heat doesn't settle it between the other two.
    // Both riders' pages then show the same record.
    const settled = heat.won ? heat.opponents : heat.opponents.filter((o) => o._id === heat.winnerId)
    for (const opponent of settled) {
      const rival = rivals.get(opponent._id) ?? { ...opponent, wins: 0, losses: 0 }
      if (heat.won) rival.wins++
      else rival.losses++
      rivals.set(opponent._id, rival)
    }
  }
  return [...rivals.values()]
    .filter((rival) => rival.wins + rival.losses > 1)
    .sort((a, b) => b.wins + b.losses - (a.wins + a.losses) || a.name.localeCompare(b.name))
    .slice(0, limit)
}
