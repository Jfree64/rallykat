import 'server-only'
import { cache } from 'react'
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

/** Results for an account's linked player. Null if there isn't one, or it couldn't be loaded. */
export const getRaceRecord = cache(async (playerId: string | null): Promise<PlayerRecord | null> => {
  if (!playerId) return null
  try {
    return await getPlayerRecord(playerId)
  } catch (error) {
    console.error('Error fetching player record:', error)
    return null
  }
})
