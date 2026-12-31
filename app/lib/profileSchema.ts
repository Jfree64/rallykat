import 'server-only'
import { z } from 'zod'
import { BIKE_COLOR_FIELDS, BIKE_HARDWARE, CHAINRING_TEETH, COG_TEETH, getBikeType, isBikeLogo } from './bike'
import {
  EDITABLE_PROFILE_FIELDS,
  RACE_NUMBER_PATTERN,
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

const optionalColor = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => (v === '' ? null : v))
  .refine((v) => v === null || /^#[0-9a-f]{6}$/.test(v), 'Use a hex color like #ea36af')

const optionalTeeth = ({ min, max }: { min: number; max: number }, label: string) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === '' || (/^\d{1,3}$/.test(v) && Number(v) >= min && Number(v) <= max),
      `${label} must be between ${min} and ${max} teeth`,
    )
    .transform((v) => (v === '' ? null : Number(v)))

const optionalChoice = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))

const ownedImagePath = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))

// Pass the result of `profileFormValues(formData)`. Image paths are checked
// separately (`isOwnImagePath`, then that the object exists).
const profileFields = z.object({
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
  race_number: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || RACE_NUMBER_PATTERN.test(v), 'Use 1 to 3 digits'),
  bio: optionalText(300, 'Bio'),
  emoji: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || isSingleEmoji(v), 'Pick a single emoji'),
  color: optionalColor,
  racing_style: z
    .string()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || RACING_STYLE_VALUES.includes(v), 'Pick a racing style')
    .transform((v) => v as RacingStyle | null),
  bike_brand: optionalText(40, 'Brand'),
  bike_name: optionalText(60, 'Model'),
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
  bike_type: optionalChoice.refine((v) => v === null || getBikeType(v) !== null, 'Pick a kind of bike'),
  bike_bars: optionalChoice,
  bike_wheels: optionalChoice,
  bike_hardware: optionalChoice.refine((v) => v === null || Object.hasOwn(BIKE_HARDWARE, v), 'Pick silver or black'),
  bike_frame_color: optionalColor,
  bike_fork_color: optionalColor,
  bike_bars_color: optionalColor,
  bike_accent_color: optionalColor,
  bike_rims_color: optionalColor,
  bike_glow_color: optionalColor,
  bike_logo: optionalChoice.refine((v) => v === null || isBikeLogo(v), 'Upload that logo again'),
  gear_chainring: optionalTeeth(CHAINRING_TEETH, 'Chainring'),
  gear_cog: optionalTeeth(COG_TEETH, 'Cog'),
})

export const profileFormSchema = profileFields
  .superRefine((v, ctx) => {
    const type = getBikeType(v.bike_type)
    const offers = (options: readonly string[], value: string | null) => value === null || options.includes(value)
    if (type && !offers(type.bars, v.bike_bars)) {
      ctx.addIssue({ code: 'custom', path: ['bike_bars'], message: 'Pick handlebars that fit this bike' })
    }
    if (type && !offers(type.wheels, v.bike_wheels)) {
      ctx.addIssue({ code: 'custom', path: ['bike_wheels'], message: 'Pick wheels that fit this bike' })
    }
    if ((v.gear_chainring === null) !== (v.gear_cog === null)) {
      const missing = v.gear_cog === null ? 'gear_cog' : 'gear_chainring'
      ctx.addIssue({ code: 'custom', path: [missing], message: 'Enter both the chainring and the cog' })
    }
  })
  // Don't keep leftovers from another kind of bike, or from no bike at all.
  .transform((v) => {
    const type = getBikeType(v.bike_type)
    const clean = { ...v }
    if (!type) clean.bike_bars = clean.bike_wheels = clean.bike_hardware = clean.bike_logo = null
    for (const field of BIKE_COLOR_FIELDS) {
      if (!type?.paint.includes(field)) clean[field] = null
    }
    return clean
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
