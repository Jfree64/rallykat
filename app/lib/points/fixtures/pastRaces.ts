import { readFileSync } from 'node:fs'
import type { LegacyPlayer, ScoredHeat } from '../types.ts'

type HeatRow = [level: number, round: number, redemption: 0 | 1, players: string[], winner: string, second: string | null]
type Scores = [mwScore: number | null, efScore: number | null, score: number | null]

const data: { heats: Record<RaceName, HeatRow[]>; scores: Record<string, Scores> } = JSON.parse(
  readFileSync(new URL('./pastRaces.json', import.meta.url), 'utf8'),
)

/** Imperium and Carthage were in Empire Fall, NOS in Most Wanted. */
export type RaceName = 'Imperium' | 'Carthage' | 'NOS'

export const pastRace = (name: RaceName): (ScoredHeat & { players: string[]; winner: string })[] =>
  data.heats[name].map(([level, round, redemption, players, winner, second]) => ({
    level,
    round,
    redemption: redemption === 1,
    players,
    winner,
    second,
  }))

export const pastPlayers: LegacyPlayer[] = Object.entries(data.scores).map(([_id, [mwScore, efScore, score]]) => ({
  _id,
  mwScore,
  efScore,
  score,
}))
