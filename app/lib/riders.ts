import 'server-only'
import { linkAccounts } from './playerLink'
import { profileDisplayName, profileImageUrl, type Profile } from './profile'
import { ALL_TIME, buildStandings } from './points/standings.ts'
import type { Standing } from './points/types.ts'
import { getPlayers, getStandings, isBuildPhase, type PlayerSummary } from './sanity'
import { createPublicClient } from './supabase/public'

// A rider is a Sanity player, an account with a public profile, or both (see ./playerLink).
// Accounts have a public profile once they pick a username.

export interface Rider {
  id: string
  /** Sanity player `_id`. Null for accounts that haven't raced. */
  playerId: string | null
  href: string
  name: string
  nickname: string | null
  /** "@username" for accounts, otherwise the player's 3-letter handle. */
  handle: string | null
  emoji: string | null
  color: string | null
  avatarUrl: string | null
  /** Position in the current season. Ties share a rank. */
  rank: number | null
  /** Points in the current season. */
  points: number | null
  /** Everything the search box matches on. */
  keywords: string[]
}

type Account = Pick<
  Profile,
  'id' | 'display_name' | 'nickname' | 'emoji' | 'color' | 'avatar_path' | 'instagram' | 'player_id'
> & { username: string }

const ACCOUNT_COLUMNS = 'id, username, display_name, nickname, emoji, color, avatar_path, instagram, player_id'

const PAGE_SIZE = 1000 // Supabase's default row limit per request.
const TIMEOUT_MS = 8000

export const accountHref = (username: string) => `/u/${username}`
export const playerHref = (player: { _id: string; slug: string | null }) => `/players/${player.slug ?? player._id}`

// Newest first.
async function getAccounts(): Promise<Account[]> {
  const supabase = createPublicClient()
  if (!supabase) return []

  const accounts: Account[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('profiles')
      .select(ACCOUNT_COLUMNS)
      .not('username', 'is', null)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, from + PAGE_SIZE - 1)
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
      .overrideTypes<Account[], { merge: false }>()
    if (error) throw new Error(`Failed to load accounts: ${error.message}`)
    accounts.push(...data)
    if (data.length < PAGE_SIZE) return accounts
  }
}

function toRider(player: PlayerSummary | null, account: Account | null, standing?: Standing): Rider {
  const username = account?.username ?? null
  const name = account?.display_name || player?.name || profileDisplayName({ display_name: null, username })
  const nickname = account?.nickname || player?.nickname || null
  return {
    id: account?.id ?? player!._id,
    playerId: player?._id ?? null,
    href: username ? accountHref(username) : playerHref(player!),
    name,
    // Many players have their name repeated as a nickname.
    nickname: nickname?.toLowerCase() === name.toLowerCase() ? null : nickname,
    // An account with no name yet already shows its username as the name.
    handle: username ? (name === `@${username}` ? null : `@${username}`) : (player?.handle ?? null),
    emoji: account?.emoji || player?.emoji || null,
    color: account?.color || player?.color || null,
    avatarUrl: profileImageUrl(account?.avatar_path),
    rank: standing?.rank ?? null,
    points: standing?.points ?? null,
    keywords: [name, nickname, username, player?.name, player?.nickname, player?.handle].filter(
      (v): v is string => Boolean(v),
    ),
  }
}

// An outage can't fail a deploy, but in production it throws so ISR keeps the last good page.
// In development there's no such page, so show whatever did load.
async function loadOr<T>(request: Promise<T>, fallback: T): Promise<T> {
  try {
    return await request
  } catch (error) {
    if (process.env.NODE_ENV === 'production' && !isBuildPhase()) throw error
    console.error('Error loading riders:', error)
    return fallback
  }
}

const loadStandings = () => loadOr(getStandings(), buildStandings([]))

const byPlayer = (riders: Standing[] = []) => new Map(riders.map((standing) => [standing.playerId, standing]))

/** Everyone: ranked players in order, then other players, then accounts that haven't raced. */
export async function getRiders(): Promise<Rider[]> {
  const [players, accounts, standings] = await Promise.all([
    loadOr(getPlayers(), []),
    loadOr(getAccounts(), []),
    loadStandings(),
  ])
  const links = linkAccounts(players, accounts.toReversed()) // Oldest first.
  const linked = new Set([...links.values()].map((account) => account.id))
  const current = byPlayer(standings.seasons[0]?.riders)

  return [
    ...players.map((player) => toRider(player, links.get(player._id) ?? null, current.get(player._id))),
    ...accounts
      .filter((account) => !linked.has(account.id))
      .map((account) => toRider(null, account)),
  ]
}

export interface Leaderboard {
  /** The last part of its address. */
  key: string
  name: string
  /** Only riders with points, best first. */
  riders: Rider[]
}

/**
 * A board for every season with points, newest first, then all-time. While everything still comes
 * from the old fields there's only the current season.
 */
export async function getLeaderboards(): Promise<Leaderboard[]> {
  const [riders, { seasons, career, legacyOnly }] = await Promise.all([getRiders(), loadStandings()])
  const toBoard = (key: string, name: string, standings: Standing[]): Leaderboard => {
    const ranked = byPlayer(standings)
    return {
      key,
      name,
      riders: riders
        .flatMap((rider) => {
          const standing = rider.playerId ? ranked.get(rider.playerId) : undefined
          return standing ? [{ ...rider, rank: standing.rank, points: standing.points }] : []
        })
        .sort((a, b) => a.rank - b.rank), // Stable, so ties stay in order.
    }
  }
  const boards = seasons.map((season) => toBoard(season.key, season.name, season.riders))
  return legacyOnly ? boards.slice(0, 1) : [...boards, toBoard(ALL_TIME, 'All-time', career)]
}
