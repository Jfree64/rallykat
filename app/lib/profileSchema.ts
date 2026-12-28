import 'server-only'
import { z } from 'zod'
import {
  EDITABLE_PROFILE_FIELDS,
  RACING_STYLES,
  RESERVED_USERNAMES,
  USERNAME_PATTERN,
  isSingleEmoji,
  normalizeInstagram,
  type EditableProfileField,
  type RacingStyle,
} from './profile'

// Server-side profile form validation. Kept out of ./profile so zod stays out
// of client bundles.

const RACING_STYLE_VALUES: readonly string[] = RACING_STYLES.map((s) => s.value)

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .transform((v) => (v === '' ? null : v))

const ownedImagePath = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))

// Pass the result of `profileFormValues(formData)`. Image paths are checked
// separately (`isOwnImagePath`, then that the object exists).
export const profileFormSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(USERNAME_PATTERN, 'Use 3–24 lowercase letters, numbers or underscores')
    .refine((v) => !RESERVED_USERNAMES.has(v), 'That username is reserved'),
  display_name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(50, 'Name must be 50 characters or fewer'),
  nickname: optionalText(30, 'Nickname'),
  bio: optionalText(300, 'Bio'),
  emoji: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || isSingleEmoji(v), 'Pick a single emoji'),
  color: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || /^#[0-9a-f]{6}$/.test(v), 'Use a hex color like #ea36af'),
  racing_style: z
    .string()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || RACING_STYLE_VALUES.includes(v), 'Pick a racing style')
    .transform((v) => v as RacingStyle | null),
  bike_name: optionalText(60, 'Bike'),
  hometown: optionalText(60, 'Hometown'),
  instagram: z
    .string()
    .transform(normalizeInstagram)
    .refine(
      (v) => v === '' || (/^[A-Za-z0-9._]{1,30}$/.test(v) && !/instagram\.com|instagr\.am/i.test(v)),
      'Enter a valid Instagram handle',
    )
    .transform((v) => (v === '' ? null : v)),
  avatar_path: ownedImagePath,
  bike_path: ownedImagePath,
})

export type ProfileFormInput = z.input<typeof profileFormSchema>

// Line breaks arrive as CRLF; store LF so lengths match the client counter.
export function profileFormValues(formData: FormData): Record<EditableProfileField, string> {
  return Object.fromEntries(
    EDITABLE_PROFILE_FIELDS.map((f) => {
      const v = formData.get(f)
      return [f, typeof v === 'string' ? v.replace(/\r\n?/g, '\n') : '']
    }),
  ) as Record<EditableProfileField, string>
}
