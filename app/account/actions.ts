'use server'

import { revalidatePath } from 'next/cache'
import {
  EDITABLE_PROFILE_FIELDS,
  PROFILE_COLUMNS,
  PROFILE_IMAGES_BUCKET,
  instagramKey,
  isOwnImagePath,
  type EditableProfileField,
  type Profile,
  type ProfileFormErrors,
  type ProfileImageKind,
} from '../lib/profile'
import { accountKey, matchPlayer } from '../lib/playerLink'
import { profileFormSchema, profileFormValues } from '../lib/profileSchema'
import { getCurrentUser } from '../lib/supabase/server'

export type ProfileFormState =
  | { status: 'idle' }
  | { status: 'success'; message: string; profile: Profile; firstTime: boolean }
  | {
      status: 'error'
      errors: ProfileFormErrors
      /** What was submitted, so the form can be refilled (e.g. without JS). */
      values?: Record<EditableProfileField, string>
    }

const isEditableField = (key: unknown): key is EditableProfileField =>
  typeof key === 'string' && (EDITABLE_PROFILE_FIELDS as readonly string[]).includes(key)

const IMAGE_KINDS: readonly ProfileImageKind[] = ['avatar', 'bike']

export async function updateProfile(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const raw = profileFormValues(formData)
  const fail = (errors: ProfileFormErrors): ProfileFormState => ({ status: 'error', errors, values: raw })

  const auth = await getCurrentUser()
  if (!auth) return fail({ form: 'Your session has expired. Sign in again to save your profile.' })
  const { supabase, user } = auth

  const parsed = profileFormSchema.safeParse(raw)
  if (!parsed.success) {
    const errors: ProfileFormErrors = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      const key = isEditableField(field) ? field : 'form'
      errors[key] ??= issue.message
    }
    return fail(errors)
  }
  const values = parsed.data

  const imageErrors: ProfileFormErrors = {}
  for (const kind of IMAGE_KINDS) {
    if (!isOwnImagePath(values[`${kind}_path`], user.id, kind)) {
      imageErrors[`${kind}_path`] = 'That photo upload is invalid. Upload it again.'
    }
  }
  if (Object.keys(imageErrors).length) return fail(imageErrors)

  const { data: current, error: readError } = await supabase
    .from('profiles')
    .select('username, instagram, avatar_path, bike_path')
    .eq('id', user.id)
    .maybeSingle<Pick<Profile, 'username' | 'instagram' | 'avatar_path' | 'bike_path'>>()
  if (readError) {
    console.error('Error reading profile:', readError)
    return fail({ form: 'Unable to load your profile. Try again.' })
  }

  // A new photo must still exist: a stale tab or second device may submit one
  // that a later save already replaced and deleted.
  const storage = supabase.storage.from(PROFILE_IMAGES_BUCKET)
  try {
    const missing = await Promise.all(
      IMAGE_KINDS.map(async (kind) => {
        const path = values[`${kind}_path`]
        if (!path || path === current?.[`${kind}_path`]) return null
        const { data: found } = await storage.exists(path)
        return found ? null : kind
      }),
    )
    for (const kind of missing) {
      if (kind) imageErrors[`${kind}_path`] = 'That photo is no longer available. Upload it again.'
    }
  } catch (err) {
    console.error('Error checking profile images:', err)
    return fail({ form: 'Unable to check your photos. Try again.' })
  }
  if (Object.keys(imageErrors).length) return fail(imageErrors)

  // The signup trigger normally creates the row; insert if it's somehow missing.
  let { data: rows, error } = await supabase
    .from('profiles')
    .update(values)
    .eq('id', user.id)
    .select(PROFILE_COLUMNS)
    .overrideTypes<Profile[], { merge: false }>()
  if (!error && (!rows || rows.length === 0)) {
    ;({ data: rows, error } = await supabase
      .from('profiles')
      .insert({ id: user.id, ...values })
      .select(PROFILE_COLUMNS)
      .overrideTypes<Profile[], { merge: false }>())
  }

  if (error) {
    if (error.code === '23505') {
      return fail({ username: 'That username is taken' })
    }
    if (error.code === '23514') {
      return fail({ form: 'Some fields aren’t valid. Check them and try again.' })
    }
    console.error('Error saving profile:', error)
    return fail({ form: 'Unable to save your profile. Try again.' })
  }

  const profile = rows?.[0]
  if (!profile) return fail({ form: 'Unable to save your profile. Try again.' })

  // Clean up photos that were replaced or removed. Best effort: a failure
  // here just leaves an orphaned file behind.
  const stale = IMAGE_KINDS.flatMap((kind) => {
    const path = current?.[`${kind}_path`]
    return path && path !== profile[`${kind}_path`] && isOwnImagePath(path, user.id, kind) ? [path] : []
  })
  if (stale.length) {
    try {
      const { error: removeError } = await storage.remove(stale)
      if (removeError) console.error('Error removing old profile images:', removeError)
    } catch (err) {
      console.error('Error removing old profile images:', err)
    }
  }

  const oldUsername = current?.username ?? null
  for (const username of new Set([profile.username, oldUsername])) {
    if (!username) continue
    revalidatePath(`/u/${username}`)
    revalidatePath(`/u/${username}/card`)
  }
  // Both lists show profile details, and player pages redirect to a linked account's username.
  revalidatePath('/players')
  revalidatePath('/leaderboard')
  revalidatePath('/leaderboard/[series]', 'page')
  const instagramChanged = instagramKey(current?.instagram) !== instagramKey(profile.instagram)
  if (oldUsername !== profile.username || instagramChanged) revalidatePath('/players/[player]', 'page')
  revalidatePath('/account')

  const firstTime = !oldUsername
  let message = firstTime ? 'Profile created.' : 'Profile saved.'
  if (!current || accountKey(current) !== accountKey(profile)) {
    // Already saved, so a failure here only costs the extra line.
    const match = await matchPlayer(profile).catch((err) => {
      console.error('Error matching an account to a player:', err)
      return null
    })
    if (match && !match.taken) message += ' Your race results are now on your profile.'
    else if (match && instagramChanged) message += ' The race results for that Instagram are already on another account.'
  }

  return {
    status: 'success',
    message,
    profile,
    firstTime,
  }
}
