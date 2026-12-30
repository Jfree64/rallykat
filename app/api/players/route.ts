import { NextResponse } from "next/server"
import { getSeasonPoints } from "../../lib/points/standings.ts"
import { getPlayers, getStandings } from "../../lib/sanity"

export async function GET() {
  try {
    const [players, standings] = await Promise.all([getPlayers(), getStandings()])
    return NextResponse.json({
      players: players.map((player) => ({ ...player, seasons: getSeasonPoints(standings, player._id) })),
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
