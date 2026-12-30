// The 3D bike on a rider's profile. Models come from scripts/bikes.py, which names its parts after
// the options here. Keep the values in sync with supabase/migrations/*_profile_bike*.sql too.

import { DEFAULT_PROFILE_COLOR } from './profile'

export const BIKE_BARS = {
  drop: 'Drops',
  flat: 'Flats',
  riser: 'Risers',
  bullhorn: 'Bullhorns',
  swept: 'Swept back',
  bmx: 'BMX',
} as const

export const BIKE_WHEELS = {
  spoked: 'Spoked',
  deep: 'Deep rims',
  mag: 'Mags',
  disc: 'Rear disc',
} as const

/** The finish on the chainring, cranks, seatpost, stem, bars and so on. */
export const BIKE_HARDWARE = {
  silver: { label: 'Silver', color: '#c9ced6' },
  black: { label: 'Black', color: '#2b2d33' },
} as const

/** The cargo box. */
export const BIKE_WOOD = '#b98650'

export type BikeBars = keyof typeof BIKE_BARS
export type BikeWheels = keyof typeof BIKE_WHEELS
export type BikeHardware = keyof typeof BIKE_HARDWARE

/** Parts riders can paint any color, and what each is called in the models. */
export const BIKE_PAINT = {
  bike_frame_color: { label: 'Frame', material: 'frame' },
  bike_fork_color: { label: 'Fork', material: 'fork' },
  bike_bars_color: { label: 'Bars', material: 'bars' },
  bike_accent_color: { label: 'Saddle and grips', material: 'accent' },
  bike_rims_color: { label: 'Rims', material: 'rims' },
  bike_glow_color: { label: 'Underglow', material: 'glow' },
} as const

export type BikeColorField = keyof typeof BIKE_PAINT
export const BIKE_COLOR_FIELDS = Object.keys(BIKE_PAINT) as BikeColorField[]

type BikeOptions = {
  value: string
  label: string
  bars: readonly BikeBars[]
  wheels: readonly BikeWheels[]
  paint: readonly BikeColorField[]
  /** Where the logo goes. */
  logo: 'Downtube' | 'Box'
}

const PAINT = ['bike_frame_color', 'bike_accent_color', 'bike_rims_color', 'bike_glow_color'] as const

// The first of each option is the default.
export const BIKE_TYPES = [
  { value: 'road', label: 'Road', bars: ['drop', 'flat'], wheels: ['spoked', 'deep', 'disc'], paint: PAINT, logo: 'Downtube' },
  {
    value: 'track',
    label: 'Track',
    bars: ['drop', 'flat', 'riser', 'bullhorn'],
    wheels: ['spoked', 'deep', 'mag', 'disc'],
    paint: PAINT,
    logo: 'Downtube',
  },
  { value: 'mountain', label: 'Mountain', bars: ['flat', 'riser'], wheels: ['spoked'], paint: PAINT, logo: 'Downtube' },
  { value: 'commuter', label: 'Basket', bars: ['swept', 'flat', 'drop'], wheels: ['spoked'], paint: PAINT, logo: 'Downtube' },
  { value: 'bmx', label: 'BMX', bars: ['bmx'], wheels: ['spoked', 'mag'], paint: BIKE_COLOR_FIELDS, logo: 'Downtube' },
  { value: 'polo', label: 'Polo', bars: ['flat', 'riser'], wheels: ['spoked'], paint: PAINT, logo: 'Downtube' },
  { value: 'cargo', label: 'Cargo', bars: ['swept', 'flat'], wheels: ['spoked'], paint: PAINT, logo: 'Box' },
] as const satisfies readonly BikeOptions[]

export type BikeType = (typeof BIKE_TYPES)[number]['value']

export function getBikeType(value: string | null | undefined): (BikeOptions & { value: BikeType }) | null {
  return BIKE_TYPES.find((t) => t.value === value) ?? null
}

// Preset swatches for bike parts (any #rrggbb is allowed).
export const BIKE_COLORS = [
  '#ff3b30', '#f26522', '#ffd60a', '#75fa69', '#0f7a4f', '#22d3ee', '#3b82f6',
  '#8b5cf6', '#ea36af', '#ff7eb6', '#c98a4b', '#c9ced6', '#ffffff', '#17181c',
] as const

/**
 * The biggest logo, in pixels and in characters. Logos are tiny PNGs kept in the profile
 * itself as data: URLs, made by ./bikeLogo. The bike is drawn so small that more wouldn't show.
 */
export const LOGO_LIMITS = { width: 96, height: 16, length: 4096 } as const

const PNG_URL = 'data:image/png;base64,'

/** Whether this is a logo ./bikeLogo could have made. The size is checked because a short PNG can still unpack into a huge one. */
export function isBikeLogo(value: string): boolean {
  if (value.length > LOGO_LIMITS.length || !value.startsWith(PNG_URL)) return false
  const data = value.slice(PNG_URL.length)
  if (data.length < 64 || data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return false
  const header = atob(data.slice(0, 32))
  if (!header.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR')) return false
  const [width, height] = [16, 20].map((at) =>
    [0, 1, 2, 3].reduce((n, i) => n * 256 + header.charCodeAt(at + i), 0),
  )
  return width > 0 && width <= LOGO_LIMITS.width && height > 0 && height <= LOGO_LIMITS.height
}

/** The profile columns that describe the 3D bike. */
export type BikeColumns = Record<
  'bike_type' | 'bike_bars' | 'bike_wheels' | 'bike_hardware' | 'bike_logo' | BikeColorField,
  string | null
>

export interface BikeBuild {
  type: BikeType
  bars: BikeBars
  wheels: BikeWheels
  hardware: BikeHardware
  glow: boolean
  /** As a data: URL. */
  logo: string | null
  /** By material name. */
  colors: Record<(typeof BIKE_PAINT)[BikeColorField]['material'] | 'hardware', string>
}

/** `value` if this kind of bike comes with it, otherwise the kind's default. */
export function pickOption<T extends string>(options: readonly T[], value: string | null | undefined): T {
  return options.find((option) => option === value) ?? options[0]
}

const HARDWARE_FINISHES = Object.keys(BIKE_HARDWARE) as BikeHardware[]

/** What to draw, or null if the rider hasn't picked a bike. Anything they haven't painted gets a default. */
export function getBikeBuild(profile: BikeColumns & { color: string | null }): BikeBuild | null {
  const type = getBikeType(profile.bike_type)
  if (!type) return null
  const hardware = pickOption(HARDWARE_FINISHES, profile.bike_hardware)
  const metal = BIKE_HARDWARE[hardware].color
  const frame = profile.bike_frame_color || profile.color || DEFAULT_PROFILE_COLOR
  return {
    type: type.value,
    bars: pickOption(type.bars, profile.bike_bars),
    wheels: pickOption(type.wheels, profile.bike_wheels),
    hardware,
    // Off unless it has a color.
    glow: Boolean(profile.bike_glow_color),
    logo: profile.bike_logo && isBikeLogo(profile.bike_logo) ? profile.bike_logo : null,
    colors: {
      frame,
      fork: profile.bike_fork_color || frame,
      bars: profile.bike_bars_color || metal,
      accent: profile.bike_accent_color || '#c98a4b',
      rims: profile.bike_rims_color || '#c9ced6',
      glow: profile.bike_glow_color || profile.color || DEFAULT_PROFILE_COLOR,
      hardware: metal,
    },
  }
}

/** The color of whatever the logo is on. */
export function logoBackground(build: BikeBuild): string {
  return getBikeType(build.type)!.logo === 'Box' ? BIKE_WOOD : build.colors.frame
}

/** "Track bike, drops, mags, silver hardware" */
export function describeBuild(build: BikeBuild): string {
  const type = getBikeType(build.type)!
  return [
    `${type.label} bike`,
    type.bars.length > 1 && BIKE_BARS[build.bars].toLowerCase(),
    type.wheels.length > 1 && BIKE_WHEELS[build.wheels].toLowerCase(),
    `${build.hardware} hardware`,
    build.glow && 'underglow',
    build.logo && 'custom logo',
  ]
    .filter(Boolean)
    .join(', ')
}

// Teeth. Wide enough for anything from a BMX to a time trial bike.
export const CHAINRING_TEETH = { min: 18, max: 70 } as const
export const COG_TEETH = { min: 8, max: 52 } as const

type Teeth = string | number | null | undefined

/** 49 and 17 → { ratio: "2.88", teeth: "49×17" }. Null unless both are plausible. */
export function describeGear(chainring: Teeth, cog: Teeth): { ratio: string; teeth: string } | null {
  const front = Number(chainring)
  const rear = Number(cog)
  const fits = (n: number, { min, max }: { min: number; max: number }) => Number.isInteger(n) && n >= min && n <= max
  if (!fits(front, CHAINRING_TEETH) || !fits(rear, COG_TEETH)) return null
  return { ratio: (front / rear).toFixed(2), teeth: `${front}×${rear}` }
}
