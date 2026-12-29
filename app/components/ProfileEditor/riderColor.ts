import type { CSSProperties } from 'react'

type RGB = [number, number, number]

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

// "#ABC", "abc", "#aabbcc" → "#aabbcc"; anything else → null.
export function normalizeHexColor(value: string | null | undefined): string | null {
  const match = value?.trim().match(HEX)
  if (!match) return null
  const hex = match[1].toLowerCase()
  return `#${hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex}`
}

// Color names used on older Sanity players; accounts always store hex.
const NAMED_COLORS: Record<string, string> = {
  black: '#000000', blue: '#0000ff', gray: '#808080', green: '#008000', grey: '#808080',
  magenta: '#ff00ff', orange: '#ffa500', pink: '#ffc0cb', purple: '#800080', red: '#ff0000',
  white: '#ffffff', yellow: '#ffff00',
}

function toRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function toHex(rgb: RGB): string {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

// WCAG relative luminance.
function luminance([r, g, b]: RGB): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

const contrastOnBlack = (rgb: RGB) => (luminance(rgb) + 0.05) / 0.05

type LCH = { l: number; c: number; h: number }

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

function toOklch(rgb: RGB): LCH {
  const [r, g, b] = rgb.map((c) => toLinear(c / 255))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(A, B), h: Math.atan2(B, A) }
}

// Null when the color is outside sRGB.
function fromOklch({ l: L, c, h }: LCH): RGB | null {
  const A = c * Math.cos(h)
  const B = c * Math.sin(h)
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
  if (linear.some((v) => v < -0.0005 || v > 1.0005)) return null
  return linear.map((v) => toGamma(Math.min(1, Math.max(0, v))) * 255) as RGB
}

/**
 * Raises the lightness until the color reaches `ratio` contrast against black. The hue stays, and so
 * does as much of the color as the screen can show, so navy turns into blue rather than gray.
 * Grays print as silver: a flat sheet of mid gray looks like it's switched off.
 */
function liftForBlack(rgb: RGB, ratio: number): RGB {
  const { l, c, h } = toOklch(rgb)
  const isGray = c < 0.03
  if (!isGray && contrastOnBlack(rgb) >= ratio) return rgb
  // Dark colors have little chroma to begin with, so aim for a full-strength ink.
  const chroma = isGray ? c : Math.max(c, 0.17)
  for (let lifted = isGray ? Math.max(l, 0.83) : l; lifted < 1; lifted += 0.01) {
    let fit: RGB | null = null
    for (let k = chroma; k >= 0 && !fit; k -= 0.005) fit = fromOklch({ l: lifted, c: k, h })
    if (fit && contrastOnBlack(fit) >= ratio) return fit
  }
  return [255, 255, 255]
}

// What riders who haven't picked a color print in: --acid in globals.css, like on the players page.
const NO_COLOR = '#78ff5a'

/**
 * CSS custom properties for a rider's accent color, adjusted so any
 * user-picked color stays visible on the black site background:
 * --rider-color (borders, rings, glows; ≥3:1 on black),
 * --rider-ink (accent text; ≥4.5:1 on black),
 * --rider-on (text drawn on top of --rider-color).
 */
export function riderColorVars(color: string | null | undefined): CSSProperties {
  const named = NAMED_COLORS[color?.trim().toLowerCase() ?? '']
  const rgb = toRgb(named ?? normalizeHexColor(color) ?? NO_COLOR)
  const ring = liftForBlack(rgb, 3)
  return {
    '--rider-color': toHex(ring),
    '--rider-ink': toHex(liftForBlack(rgb, 4.5)),
    '--rider-on': luminance(ring) > 0.18 ? '#000' : '#fff',
  } as CSSProperties
}
