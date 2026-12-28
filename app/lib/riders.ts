import 'server-only'
import { profileDisplayName, profileImageUrl, type Profile } from './profile'
import { getPlayers, isBuildPhase, type PlayerSummary } from './sanity'
import { createPublicClient } from './supabase/public'

// A rider is a Sanity player, an account with a public profile, or both (linked by
// profiles.player_id). Accounts have a public profile once they pick a username.

export interface Rider {
  id: string
  href: string
  name: string
  nickname: string | null
  /** "@username" for accounts, otherwise the player's 3-letter handle. */
  handle: string | null
  emoji: string | null
  color: string | null
  avatarUrl: string | null
  /** Most Wanted position, counted the way /leaderboard does (ties share a rank). */
  rank: number | null
  /** Most Wanted points. */
  points: number | null
  /** Everything the search box matches on. */
  keywords: string[]
}

type Account = Pick<
  Profile,
  'id' | 'display_name' | 'nickname' | 'emoji' | 'color' | 'avatar_path' | 'player_id'
> & { username: string }

const ACCOUNT_COLUMNS = 'id, username, display_name, nickname, emoji, color, avatar_path, player_id'

const PAGE_SIZE = 1000 // Supabase's default row limit per request.
const TIMEOUT_MS = 8000

export const accountHref = (username: string) => `/u/${username}`
export const playerHref = (player: { _id: string; slug: string | null }) => `/players/${player.slug ?? player._id}`

// Newest first, so new riders are easy to spot below the ranked players.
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

/** The username of the account linked to a Sanity player, if there is one. */
export async function getLinkedUsername(playerId: string): Promise<string | null> {
  const supabase = createPublicClient()
  if (!supabase) return null
  const { data, error } = await supabase
    .from('profiles')
    .select('username')
    .eq('player_id', playerId)
    .not('username', 'is', null)
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    .maybeSingle<{ username: string }>()
  if (error) throw new Error(`Failed to look up the account for player ${playerId}: ${error.message}`)
  return data?.username ?? null
}

function toRider(player: PlayerSummary | null, account: Account | null, rank: number | null): Rider {
  const username = account?.username ?? null
  const name = account?.display_name || player?.name || profileDisplayName({ display_name: null, username })
  const nickname = account?.nickname || player?.nickname || null
  return {
    id: account?.id ?? player!._id,
    href: username ? accountHref(username) : playerHref(player!),
    name,
    // Many players have their name repeated as a nickname.
    nickname: nickname?.toLowerCase() === name.toLowerCase() ? null : nickname,
    // An account with no name yet already shows its username as the name.
    handle: username ? (name === `@${username}` ? null : `@${username}`) : (player?.handle ?? null),
    emoji: account?.emoji || player?.emoji || null,
    color: account?.color || player?.color || null,
    avatarUrl: profileImageUrl(account?.avatar_path),
    rank,
    points: rank ? (player?.mwScore ?? null) : null,
    keywords: [name, nickname, username, player?.name, player?.nickname, player?.handle].filter(
      (v): v is string => Boolean(v),
    ),
  }
}

// An outage can't fail a deploy, but in production it throws so ISR keeps the last good page.
// In development there's no such page, so show whatever did load.
async function loadOrEmpty<T>(request: Promise<T[]>): Promise<T[]> {
  try {
    return await request
  } catch (error) {
    if (process.env.NODE_ENV === 'production' && !isBuildPhase()) throw error
    console.error('Error loading riders:', error)
    return []
  }
}

/** Everyone on the players page: ranked players first, then accounts that haven't raced. */
export async function getRiders(): Promise<Rider[]> {
  const [players, accounts] = await Promise.all([loadOrEmpty(getPlayers()), loadOrEmpty(getAccounts())])
  const byPlayer = new Map(accounts.flatMap((a) => (a.player_id ? [[a.player_id, a] as const] : [])))
  const playerIds = new Set(players.map((p) => p._id))
  // Distinct scores, best first: a score's position is its rank.
  const scores = [...new Set(players.map((p) => p.mwScore ?? 0).filter((score) => score > 0))].sort((a, b) => b - a)

  return [
    ...players.map((player) => toRider(player, byPlayer.get(player._id) ?? null, scores.indexOf(player.mwScore ?? 0) + 1 || null)),
    ...accounts
      .filter((account) => !account.player_id || !playerIds.has(account.player_id))
      .map((account) => toRider(null, account, null)),
  ]
}
