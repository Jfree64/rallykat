import { NORD_GLYPHS, NORD_KERNING, NORD_SPACE } from './nordMetrics'

// Sizes a line of Nord capitals so its ink runs exactly from one edge of its container to the other.

const WORD_GAP = NORD_SPACE - 170 // Nord's own space is too wide this big.

// Characters the font doesn't have come from other fonts.
const EMOJI = /[\p{Emoji_Presentation}\ufe0f\u20e3]/u
const SQUARE = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\uff01-\uff60\p{Extended_Pictographic}]/u
const EMOJI_ADVANCE = 1250 // Systems differ. This is on the wide side.
const SQUARE_ADVANCE = 1000
const DEFAULT_ADVANCE = 860 // Roughly a capital.

export interface FittedLine {
  text: string
  /** Width of the ink, in em. */
  em: number
  /** How far the ink starts from the text's origin, in em. */
  start: number
}

/** Splits text into what gets drawn. Flags, families and skin tones are several characters in one. */
function toChars(text: string): string[] {
  if (!EMOJI.test(text) || typeof Intl.Segmenter !== 'function') return Array.from(text)
  return Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment)
}

function otherAdvance(char: string) {
  if (EMOJI.test(char)) return EMOJI_ADVANCE
  return SQUARE.test(char) ? SQUARE_ADVANCE : DEFAULT_ADVANCE
}

const findGlyph = (char: string) => NORD_GLYPHS[char] ?? (EMOJI.test(char) ? undefined : NORD_GLYPHS[char.normalize('NFD')[0]])

export function measure(text: string, tracking = 0): FittedLine {
  const chars = toChars(text.toUpperCase())
  let width = 0
  let start = 0
  let end = 0
  chars.forEach((char, i) => {
    const glyph = findGlyph(char)
    const advance = char === ' ' ? WORD_GAP : (glyph?.[0] ?? otherAdvance(char))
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
  // runs[from][n] is the n + 1 words starting at `from`, on one line. Each is measured only once:
  // trying every way to break a long name takes seconds.
  const runs = words.map((_, from) => words.slice(from).map((_, n) => measure(words.slice(from, from + n + 1).join(' '), tracking)))
  // best[from] is the words from `from` to the end on `count` lines, broken so the widest is narrowest.
  const best = runs.map((run) => {
    const line = run[run.length - 1]
    return { lines: [line], width: line.em }
  })

  for (let count = 2; count <= words.length && best[0].width > maxEm; count++) {
    for (let from = 0; from <= words.length - count; from++) {
      let width = Infinity
      let next = 0
      for (let i = from + 1; i <= words.length - count + 1; i++) {
        const widest = Math.max(runs[from][i - from - 1].em, best[i].width)
        if (widest < width) {
          width = widest
          next = i
        }
      }
      best[from] = { lines: [runs[from][next - from - 1], ...best[next].lines], width }
    }
  }
  return best[0].lines
}
