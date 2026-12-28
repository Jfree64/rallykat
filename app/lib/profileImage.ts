import { SUPABASE_URL } from './supabase/config'

// Zod-free profile helpers, safe to import from the always-loaded nav bundle.

export const PROFILE_IMAGES_BUCKET = 'profile-images'

// Dispatch on `window` after saving a profile so the nav picks up the change.
export const PROFILE_UPDATED_EVENT = 'rallykat:profile-updated'

// Public URL for an object in the profile-images bucket.
export function profileImageUrl(path: string | null | undefined): string | null {
  if (!path || !SUPABASE_URL) return null
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  return `${SUPABASE_URL}/storage/v1/object/public/${PROFILE_IMAGES_BUCKET}/${encoded}`
}

export function profileDisplayName(p: { display_name: string | null; username: string | null }): string {
  return p.display_name || (p.username ? `@${p.username}` : 'Anonymous rider')
}
