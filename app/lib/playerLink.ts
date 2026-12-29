import 'server-only'
import { instagramKey, type Profile } from './profile'
import { getPlayers, type PlayerSummary } from './sanity'
import { createPublicClient } from './supabase/public'

// Which account a Sanity player belongs to. In order:
//   1. the account an admin set in profiles.player_id
//   2. the oldest account with the player's Instagram handle
// Matching happens on read, so adding or removing the handle links or unlinks right away.
// Nobody checks that the handle is really theirs; an admin fixes a wrong claim with (1).

const TIMEOUT_MS = 8000

type LinkFields = Pick<Profile, 'id' | 'player_id' | 'instagram'>
type PlayerKey = Pick<PlayerSummary, '_id' | 'instagram'>

/** Pairs up everyone at once, by player id. `accounts` must be oldest first. */
export function linkAccounts<A extends LinkFields>(players: PlayerKey[], accounts: A[]): Map<string, A> {
  const byPlayerId = new Map<string, A>()
  const byInstagram = new Map<string, A>()
  for (const account of accounts) {
    const key = instagramKey(account.instagram)
    if (account.player_id) byPlayerId.set(account.player_id, account)
    else if (key && !byInstagram.has(key)) byInstagram.set(key, account)
  }

  const links = new Map<string, A>()
  for (const player of players) {
    const key = instagramKey(player.instagram)
    const account = byPlayerId.get(player._id) ?? (key ? byInstagram.get(key) : undefined)
    if (!account) continue
    links.set(player._id, account)
    // One player per account, even if two players share a handle.
    if (!account.player_id && key) byInstagram.delete(key)
  }
  return links
}

/** The account a single player belongs to. */
export async function getPlayerOwner(player: PlayerKey): Promise<{ id: string; username: string } | null> {
  const supabase = createPublicClient()
  if (!supabase) return null
  const accounts = () => supabase.from('profiles').select('id, username').not('username', 'is', null)

  const { data: assigned, error } = await accounts()
    .eq('player_id', player._id)
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    .maybeSingle<{ id: string; username: string }>()
  if (error) throw new Error(`Failed to look up the account for player ${player._id}: ${error.message}`)
  if (assigned) return assigned

  const key = instagramKey(player.instagram)
  if (!key) return null
  const { data: matched, error: matchError } = await accounts()
    .is('player_id', null)
    // ilike ignores case, but treats _ as a wildcard unless it's escaped.
    .ilike('instagram', key.replace(/[\\%_]/g, '\\$&'))
    .order('created_at')
    .order('id')
    .limit(1)
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    .maybeSingle<{ id: string; username: string }>()
  if (matchError) throw new Error(`Failed to match @${key} to an account: ${matchError.message}`)
  return matched
}

/** The player with this account's Instagram handle, and whether another account already has them. */
export async function matchInstagram(profile: LinkFields): Promise<{ playerId: string; taken: boolean } | null> {
  const key = instagramKey(profile.instagram)
  if (!key || profile.player_id) return null
  const player = (await getPlayers()).find((p) => instagramKey(p.instagram) === key)
  if (!player) return null
  const owner = await getPlayerOwner(player)
  return { playerId: player._id, taken: owner?.id !== profile.id }
}

/** The Sanity player whose results belong on this account's profile. */
export async function getLinkedPlayerId(profile: LinkFields): Promise<string | null> {
  if (profile.player_id) return profile.player_id
  const match = await matchInstagram(profile)
  return match && !match.taken ? match.playerId : null
}
