import type { BikeColumns } from './bike'
import { PROFILE_IMAGES_BUCKET, profileDisplayName, profileImageUrl } from './profileImage'

// Keep in sync with supabase/migrations/*_profiles.sql

export { PROFILE_IMAGES_BUCKET, profileDisplayName, profileImageUrl }

export const RACING_STYLES = [
  { value: 'full_send', label: 'Full Send' },
  { value: 'smooth', label: 'Smooth' },
  { value: 'tactician', label: 'Tactician' },
  { value: 'drifter', label: 'Drifter' },
  { value: 'sprinter', label: 'Sprinter' },
  { value: 'technician', label: 'Technician' },
  { value: 'chaos', label: 'Chaos' },
  { value: 'sandbagger', label: 'Sandbagger' },
] as const

export type RacingStyle = (typeof RACING_STYLES)[number]['value']

export function getRacingStyle(value: string | null | undefined) {
  return RACING_STYLES.find((s) => s.value === value) ?? null
}

// Preset swatches for the profile color picker (any #rrggbb is allowed).
export const PROFILE_COLORS = [
  '#ff3b30', '#f26522', '#f7901e', '#ffd60a', '#75fa69', '#00ffaa',
  '#22d3ee', '#3b82f6', '#8b5cf6', '#ea36af', '#ff7eb6', '#ffffff',
] as const

export const DEFAULT_PROFILE_COLOR = '#ea36af'

// Curated quick-pick emojis; any single emoji is allowed.
export const PROFILE_EMOJIS = [
  '🐱', '😼', '🐯', '🦁', '🐆', '🦊', '🐺', '🐸', '🦅',
  '🐝', '🦈', '🚲', '🏁', '🏆', '🔥', '⚡', '💨', '💀',
] as const

export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/

/** Kept as text, so 07 isn't 7. */
export const RACE_NUMBER_PATTERN = /^[0-9]{1,3}$/

// Usernames that would collide with routes or impersonate the site.
export const RESERVED_USERNAMES = new Set([
  'about', 'account', 'admin', 'api', 'auth', 'events', 'leaderboard', 'login', 'logout',
  'map', 'me', 'moderator', 'new', 'null', 'players', 'profile', 'rallykat', 'root',
  'settings', 'signin', 'signout', 'signup', 'staff', 'support', 'u', 'undefined',
])

export interface Profile extends BikeColumns {
  id: string
  username: string | null
  display_name: string | null
  nickname: string | null
  race_number: string | null
  bio: string | null
  emoji: string | null
  color: string | null
  racing_style: RacingStyle | null
  bike_brand: string | null
  /** The model. Riders from before there was a brand field may have both in here. */
  bike_name: string | null
  hometown: string | null
  instagram: string | null
  avatar_path: string | null
  bike_path: string | null
  /** Teeth. Set together with `gear_cog` or not at all. */
  gear_chainring: number | null
  gear_cog: number | null
  /**
   * Sanity `player` _id, set by an admin in the Supabase dashboard. Read-only for users.
   * Usually empty: accounts link by Instagram handle (see ./playerLink), and this overrides that.
   */
  player_id: string | null
  created_at: string
  updated_at: string
}

// Columns safe to select for public display.
export const PROFILE_COLUMNS =
  'id, username, display_name, nickname, race_number, bio, emoji, color, racing_style, bike_brand, bike_name, hometown, instagram, avatar_path, bike_path, bike_type, bike_bars, bike_wheels, bike_hardware, bike_frame_color, bike_fork_color, bike_bars_color, bike_accent_color, bike_rims_color, bike_glow_color, bike_logo, gear_chainring, gear_cog, player_id, created_at, updated_at'

// Columns users may write (mirrors the column grants in the migrations).
export const EDITABLE_PROFILE_FIELDS = [
  'username', 'display_name', 'nickname', 'race_number', 'bio', 'emoji', 'color', 'racing_style',
  'bike_brand', 'bike_name', 'hometown', 'instagram', 'avatar_path', 'bike_path',
  'bike_type', 'bike_bars', 'bike_wheels', 'bike_hardware',
  'bike_frame_color', 'bike_fork_color', 'bike_bars_color', 'bike_accent_color', 'bike_rims_color',
  'bike_glow_color', 'bike_logo',
  'gear_chainring', 'gear_cog',
] as const

export type EditableProfileField = (typeof EDITABLE_PROFILE_FIELDS)[number]
export type ProfileUpdate = Pick<Profile, EditableProfileField>

/** "Bianchi Pista", or null if neither is filled in. */
export function bikeTitle(bike: { bike_brand: string | null; bike_name: string | null } | null): string | null {
  return [bike?.bike_brand?.trim(), bike?.bike_name?.trim()].filter(Boolean).join(' ') || null
}

/** The nickname, unless it only repeats the start of the name ("Josh" for Josh Wood). */
export function shownNickname(name: string, nickname: string | null | undefined): string | null {
  const trimmed = nickname?.trim()
  return trimmed && !name.trim().toLowerCase().startsWith(trimmed.toLowerCase()) ? trimmed : null
}

// True if the string is exactly one emoji grapheme (incl. ZWJ sequences and flags).
export function isSingleEmoji(value: string): boolean {
  if (!value || value.length > 16) return false
  const segments = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)]
  if (segments.length !== 1) return false
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]️?⃣/u.test(value)
}

// Accepts "@handle", "handle", or an instagram.com / instagr.am link (with or
// without https://, www. or m.); returns the bare handle. Anything else that
// looks like a URL is left intact so validation rejects it.
export function normalizeInstagram(value: string): string {
  return value
    .trim()
    .replace(/^(?:https?:\/\/)?(?:(?:www|m)\.)?(?:instagram\.com|instagr\.am)\//i, '')
    .replace(/^@/, '')
    .replace(/\/?(?:[?#].*)?$/, '')
}

/** For comparing handles: Instagram ignores case. Null when there's no handle. */
export function instagramKey(value: string | null | undefined): string | null {
  return normalizeInstagram(value ?? '').toLowerCase() || null
}

// Field errors from the profile server action (validation lives in ./profileSchema).
export type ProfileFormErrors = Partial<Record<EditableProfileField | 'form', string>>

export type ProfileImageKind = 'avatar' | 'bike'

// Storage path for a new upload: "<uid>/<kind>-<timestamp>.<ext>".
export function profileImagePath(userId: string, kind: ProfileImageKind, ext: 'webp' | 'jpg'): string {
  return `${userId}/${kind}-${Date.now()}.${ext}`
}

const IMAGE_FILE_PATTERN: Record<ProfileImageKind, RegExp> = {
  avatar: /^avatar-[0-9]+\.(?:webp|jpg)$/,
  bike: /^bike-[0-9]+\.(?:webp|jpg)$/,
}

// Mirrors the DB check on <kind>_path: exactly the shape `profileImagePath` makes.
export function isOwnImagePath(path: string | null, userId: string, kind: ProfileImageKind): boolean {
  if (path === null) return true
  const prefix = `${userId}/`
  return Boolean(userId) && path.startsWith(prefix) && IMAGE_FILE_PATTERN[kind].test(path.slice(prefix.length))
}
