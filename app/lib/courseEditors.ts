import 'server-only'
import { getCurrentUser } from './supabase/server'

// Accounts that can add course maps to events, by email.
const EDITORS = new Set(
  (process.env.COURSE_EDITORS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
)

export async function isCourseEditor(): Promise<boolean> {
  if (!EDITORS.size) return false
  const user = (await getCurrentUser())?.user
  // Only a confirmed address proves who they are.
  return Boolean(user?.email && user.email_confirmed_at && EDITORS.has(user.email.toLowerCase()))
}
