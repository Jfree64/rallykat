import 'server-only'
import { cache } from 'react'
import { getLinkedPlayerId } from './playerLink'
import { PROFILE_COLUMNS, USERNAME_PATTERN, type Profile } from './profile'
import { getPlayerRecord, type PlayerRecord } from './sanity'
import { createPublicClient } from './supabase/public'

/** A public profile by username. */
export const getProfile = cache(async (username: string): Promise<Profile | null> => {
  if (!USERNAME_PATTERN.test(username)) return null
  const supabase = createPublicClient()
  if (!supabase) return null
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('username', username)
    .maybeSingle<Profile>()
  if (error) {
    // Throw so a transient outage doesn't get cached as a 404.
    throw new Error(`Failed to load profile @${username}: ${error.message}`)
  }
  return data
})

/** Results for an account's linked player. `failed` means there may be some, but they didn't load. */
export const getRaceRecord = cache(
  async (profile: Profile): Promise<{ player: PlayerRecord | null; failed: boolean }> => {
    try {
      const playerId = await getLinkedPlayerId(profile)
      return { player: playerId ? await getPlayerRecord(playerId) : null, failed: false }
    } catch (error) {
      console.error('Error fetching player record:', error)
      return { player: null, failed: true }
    }
  },
)
