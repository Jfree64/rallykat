import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { planBracket } from '../../app/lib/raceNight/bracket'

// Checks the rules against real brackets. The fixtures come from
// export-fixtures.mjs; until it has been run, these are reported as skipped.

interface PastHeat {
  level: number
  round: number
  redemption: boolean | null
  players: string[]
  winner: string
  second: string | null
}

const PAST = [
  { name: 'imperium', riders: 19 },
  { name: 'carthage', riders: 21 },
  { name: 'nos', riders: 17 },
]

for (const { name, riders } of PAST) {
  const file = new URL(`./fixtures/${name}.json`, import.meta.url)
  const skip = existsSync(file) ? false : 'run export-fixtures.mjs first'

  test(`${name}: a real night with ${riders} riders follows the same rules`, { skip }, () => {
    const { heats } = JSON.parse(readFileSync(file, 'utf8')) as { heats: PastHeat[] }
    const plan = planBracket(riders)!
    const inLevel = (level: number) => heats.filter((h) => h.level === level)

    assert.equal(new Set(heats.flatMap((h) => h.players)).size, riders)
    assert.deepEqual([1, 2, 3, 4].map((level) => inLevel(level).length), plan.heatsPerRound)
    // Round 1 has as many repeat appearances as the app would leave for redemption.
    assert.equal(inLevel(1).flatMap((h) => h.players).length - riders, plan.redemption)

    for (const heat of heats) {
      assert.equal(new Set(heat.players).size, heat.players.length, 'nobody races themselves')
      assert.ok(heat.players.includes(heat.winner))
      if (heat.level === 1) continue
      for (const player of heat.players) {
        const won = inLevel(heat.level - 1).some((h) => h.winner === player)
        const lost = heats.some((h) => h.level <= heat.level && h.players.includes(player) && h.winner !== player)
        assert.ok(won || lost, 'everyone later on either won their way there or was redeemed')
      }
    }
  })
}
