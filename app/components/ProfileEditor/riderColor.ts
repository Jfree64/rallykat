import type { CSSProperties } from 'react'
import { DEFAULT_PROFILE_COLOR } from '../../lib/profile'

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

// Mixes toward white until the color reaches `ratio` contrast against black.
function liftForBlack(rgb: RGB, ratio: number): RGB {
  for (let t = 0; t <= 1; t += 0.05) {
    const mixed = rgb.map((c) => c + (255 - c) * t) as RGB
    if (contrastOnBlack(mixed) >= ratio) return mixed
  }
  return [255, 255, 255]
}

/**
 * CSS custom properties for a rider's accent color, adjusted so any
 * user-picked color stays visible on the black site background:
 * --rider-color (borders, rings, glows; ≥3:1 on black),
 * --rider-ink (accent text; ≥4.5:1 on black),
 * --rider-on (text drawn on top of --rider-color).
 */
export function riderColorVars(color: string | null | undefined): CSSProperties {
  const named = NAMED_COLORS[color?.trim().toLowerCase() ?? '']
  const rgb = toRgb(named ?? normalizeHexColor(color) ?? DEFAULT_PROFILE_COLOR)
  const ring = liftForBlack(rgb, 3)
  return {
    '--rider-color': toHex(ring),
    '--rider-ink': toHex(liftForBlack(rgb, 4.5)),
    '--rider-on': luminance(ring) > 0.18 ? '#000' : '#fff',
  } as CSSProperties
}
