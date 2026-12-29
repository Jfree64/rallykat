import { NORD_GLYPHS, NORD_KERNING, NORD_SPACE } from './nordMetrics'

// Sizes a line of Nord capitals so its ink runs exactly from one edge of its container to the other.

const DEFAULT_ADVANCE = 860 // Roughly a capital, for characters the font doesn't have.
const WORD_GAP = NORD_SPACE - 170 // Nord's own space is too wide this big.

export interface FittedLine {
  text: string
  /** Width of the ink, in em. */
  em: number
  /** How far the ink starts from the text's origin, in em. */
  start: number
}

export function measure(text: string, tracking = 0): FittedLine {
  const chars = Array.from(text.toUpperCase())
  let width = 0
  let start = 0
  let end = 0
  chars.forEach((char, i) => {
    const glyph = NORD_GLYPHS[char] ?? NORD_GLYPHS[char.normalize('NFD')[0]]
    const advance = char === ' ' ? WORD_GAP : (glyph?.[0] ?? DEFAULT_ADVANCE)
    if (i === 0) start = glyph?.[1] ?? 0
    else width += NORD_KERNING[chars[i - 1] + char] ?? 0
    width += advance
    if (i === chars.length - 1) end = glyph?.[2] ?? 0
    else width += tracking * 1000
  })
  return { text, em: Math.max(width - start + end, 1) / 1000, start: start / 1000 }
}

/**
 * Breaks text into as few lines as it takes for each to be at most `maxEm` wide, then evens
 * them out. A single word is never split, so it can still come out wider.
 */
export function fitLines(text: string, maxEm: number, tracking = 0): FittedLine[] {
  const words = text.trim().split(/\s+/)
  let best: FittedLine[] = [measure(words.join(' '), tracking)]

  for (let count = 1; count <= words.length; count++) {
    best = split(words, count, tracking)
    if (Math.max(...best.map((line) => line.em)) <= maxEm) break
  }
  return best
}

// The way to break `words` into `count` lines whose widest line is narrowest.
function split(words: string[], count: number, tracking: number): FittedLine[] {
  if (count === 1) return [measure(words.join(' '), tracking)]
  let best: FittedLine[] | null = null
  let bestWidth = Infinity
  for (let i = 1; i <= words.length - count + 1; i++) {
    const lines = [measure(words.slice(0, i).join(' '), tracking), ...split(words.slice(i), count - 1, tracking)]
    const width = Math.max(...lines.map((line) => line.em))
    if (width < bestWidth) {
      best = lines
      bestWidth = width
    }
  }
  return best!
}
