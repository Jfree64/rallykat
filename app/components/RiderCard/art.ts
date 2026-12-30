import { fitLines, type FittedLine } from '../acid/fitText'
import { liquidPath } from '../acid/liquidPath'
import type { Card } from './card'
import { LOGO_PATHS } from './logo'
import type { Shape } from './shapes'

// Prints both sides of a rider's card on canvases, which ./scene then lights. Browser only.
//
// Each side is drawn twice with the same code. The first time is in ink. The second is a mask in red,
// green and blue that tells the shader what each spot is made of: see MASK.

/** Card units. The same 5:7 as a playing card. */
export const CARD_WIDTH = 1000
export const CARD_HEIGHT = 1400

/** Canvas pixels to a card unit. The card is 880 pixels wide in a post, so this leaves some to spare. */
const DETAIL = 1.4

const FRAME = 28
const LEFT = FRAME
const TOP = FRAME
const RIGHT = CARD_WIDTH - FRAME
const BOTTOM = CARD_HEIGHT - FRAME
const RULE = 7
const PAD = 26

const STYLE_TOP = 1000
const LOWER_TOP = 1094
const NAME_BOTTOM = STYLE_TOP - 24
const NAME_MAX_HEIGHT = 300
const CORNER_HEIGHT = BOTTOM - LOWER_TOP
const BRAND_WIDTH = 226
/** How tall the logo is next to its width. */
const LOGO_SHAPE = 0.83
/** The label over the big number on the back. */
const LEAD_LABEL = 76

export const BIKE_BOX = { x: LEFT, y: LOWER_TOP, width: 417, height: BOTTOM - LOWER_TOP }
/** Bigger than the window it's seen through, because it slides around behind it. */
export const PHOTO_BOX = { x: -20, y: -20, width: 1040, height: 1040 }

const CAPITAL = 0.714 // Nord's capitals, in em. Same as Fit.module.css.
const TRACKING = -0.02
const SPACE = 0.26 // Nord's own space is too wide this big.

export interface Fonts {
  display: string
  text: string
}

export interface CardArt {
  front: HTMLCanvasElement
  frontMask: HTMLCanvasElement
  back: HTMLCanvasElement
  backMask: HTMLCanvasElement
  photo: HTMLCanvasElement
}

/** What each part is printed in. */
interface Look {
  ink: string
  black: string
  /** Big type: ink on black, and black on ink. */
  type: string
  typeOnInk: string
  /** Small type has no foil, so it stays readable in the light. */
  small: string
  smallOnInk: string
  window: string
  pattern: string
  isMask: boolean
}


const print = (ink: string): Look => ({
  ink,
  black: '#000',
  type: ink,
  typeOnInk: '#000',
  small: ink,
  smallOnInk: '#000',
  window: '#000',
  pattern: ink,
  isMask: false,
})

// Red is raised foil, green is engraved foil, and blue is a window onto the photo.
const MASK: Look = {
  ink: '#002600',
  black: '#009000',
  type: '#ff0000',
  typeOnInk: '#ff0000',
  small: '#000',
  smallOnInk: '#000',
  window: '#00ffff',
  pattern: '#00ff00',
  isMask: true,
}

/** Not color-mix(), because older browsers can't use it on a canvas. */
function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${[16, 8, 0].map((shift) => Math.round(((n >> shift) & 255) * amount)).join(' ')})`
}

function makeCanvas(width: number, height: number, scale: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No 2D canvas')
  ctx.scale(scale, scale)
  return { canvas, ctx }
}

type SmallType = { weight?: number; stretch?: 'condensed' | 'normal' | 'expanded'; align?: CanvasTextAlign; maxWidth?: number; minSize?: number }

class Printer {
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly look: Look,
    readonly fonts: Fonts,
  ) {}

  box(x: number, y: number, width: number, height: number, color: string) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(x, y, width, height)
  }

  private setNord(size: number) {
    this.ctx.font = `${size}px ${this.fonts.display}`
    this.ctx.letterSpacing = `${TRACKING * size}px`
    this.ctx.textAlign = 'left'
    this.ctx.textBaseline = 'alphabetic'
  }

  /** The ink of a line of Nord at 1px, so the size can be worked out. */
  private measureNord(text: string) {
    this.setNord(100)
    const words = text.toUpperCase().split(/\s+/).filter(Boolean)
    let x = 0
    let left = 0
    let right = 0
    const at = words.map((word, i) => {
      const size = this.ctx.measureText(word)
      const start = x
      if (i === 0) left = -size.actualBoundingBoxLeft
      right = x + size.actualBoundingBoxRight
      x += size.width + SPACE * 100
      return start / 100
    })
    return { words, at, left: left / 100, width: Math.max(right - left, 1) / 100 }
  }

  /**
   * A line of Nord capitals, as big as fits. `y` is the top of the capitals. Returns the size of the ink,
   * and with no color it only measures.
   */
  nord(
    text: string,
    x: number,
    y: number,
    width: number,
    height: number,
    color: string | null,
    { align = 'left', outline = 0 }: { align?: 'left' | 'center' | 'right'; outline?: number } = {},
  ) {
    const line = this.measureNord(text)
    const size = Math.min(width / line.width, height / CAPITAL)
    const inkWidth = line.width * size
    if (color) {
      const from = x + (align === 'left' ? 0 : (width - inkWidth) / (align === 'right' ? 1 : 2)) - line.left * size
      this.setNord(size)
      this.ctx.fillStyle = this.ctx.strokeStyle = color
      this.ctx.lineWidth = outline
      this.ctx.lineJoin = 'round'
      line.words.forEach((word, i) => {
        const at = [from + line.at[i] * size, y + CAPITAL * size] as const
        if (outline) this.ctx.strokeText(word, ...at)
        this.ctx.fillText(word, ...at)
      })
      this.ctx.letterSpacing = '0px'
    }
    return { width: inkWidth, height: CAPITAL * size }
  }

  /** Archivo. `y` is the baseline. Text that's too long shrinks to `minSize`, then ends in an ellipsis. */
  small(
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    { weight = 800, stretch = 'normal', align = 'left', maxWidth = Infinity, minSize = size }: SmallType = {},
  ) {
    const { ctx } = this
    const setSize = (size: number) => (ctx.font = `${weight} ${stretch} ${size}px ${this.fonts.text}`)
    setSize(size)
    const width = ctx.measureText(text).width
    if (width > maxWidth) setSize(Math.max(minSize, Math.floor((size * maxWidth) / width)))
    ctx.textAlign = align
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = color
    let shown = text
    const chars = Array.from(text)
    while (chars.length > 1 && ctx.measureText(shown).width > maxWidth) {
      chars.pop()
      shown = `${chars.join('').trimEnd()}…`
    }
    ctx.fillText(shown, x, y)
    return ctx.measureText(shown).width
  }

  /** Two lines when it's too long for one and there's a space to break at. */
  wrap(text: string, size: number, width: number): string[] {
    this.ctx.font = `800 ${size}px ${this.fonts.text}`
    const fits = (line: string) => this.ctx.measureText(line).width <= width
    const words = text.split(/\s+/)
    if (fits(text) || words.length < 2) return [text]
    let first = 1
    while (first < words.length - 1 && fits(words.slice(0, first + 1).join(' '))) first++
    return [words.slice(0, first).join(' '), words.slice(first).join(' ')]
  }

  pattern(seed: string, x: number, y: number, width: number, height: number, stripes: number, color: string) {
    const { ctx } = this
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, width, height)
    ctx.clip()
    ctx.translate(x, y)
    ctx.fillStyle = color
    ctx.fill(new Path2D(liquidPath(seed, width, height, stripes)))
    ctx.restore()
  }

  logo(x: number, y: number, size: number, color: string) {
    const { ctx } = this
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size / 900, size / 900)
    ctx.fillStyle = color
    for (const path of LOGO_PATHS) ctx.fill(new Path2D(path))
    ctx.restore()
  }
}

/** The name in as few full-width lines as fit. */
function layOutName(name: string, width: number): (FittedLine & { height: number })[] {
  let lines: (FittedLine & { height: number })[] = []
  for (const maxEm of [3.5, 5, 6.5, 8, 11, 15, 22, 40]) {
    lines = fitLines(name, maxEm, TRACKING).map((line) => ({ ...line, height: Math.min(200, (width / line.em) * CAPITAL) }))
    if (lines.reduce((sum, line) => sum + line.height + 12, -12) <= NAME_MAX_HEIGHT) break
  }
  return lines
}

/** The number over the emoji, like the rank and suit on a playing card. */
function printCorner(p: Printer, card: Card) {
  const { ctx, look } = p
  const number = p.nord(card.corner, 0, 0, 210, 118, null)
  const width = Math.max(number.width, 104) + PAD * 2
  const gap = 22
  const suit = CORNER_HEIGHT - PAD * 2 - number.height - gap
  p.box(LEFT, TOP, width, card.emoji ? CORNER_HEIGHT : number.height + PAD * 2, look.black)
  p.nord(card.corner, LEFT + PAD, TOP + PAD, width - PAD * 2, number.height, look.type, { align: 'center' })
  const middle = LEFT + width / 2
  const suitTop = TOP + PAD + number.height + gap
  if (card.emoji && !look.isMask) {
    const size = Math.min(suit, 96)
    ctx.font = `${size * 0.9}px ${p.fonts.text}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = look.type
    ctx.fillText(card.emoji, middle, suitTop + suit / 2 + size * 0.04)
  }
}

/** RallyKat's logo and name, in the corner across from the number. */
function printBrand(p: Printer) {
  const { look } = p
  const room = BRAND_WIDTH - PAD * 2
  const left = RIGHT - BRAND_WIDTH + PAD
  p.box(RIGHT - BRAND_WIDTH, LOWER_TOP, BRAND_WIDTH, CORNER_HEIGHT, look.black)
  const name = p.nord('RallyKat', 0, 0, room, 60, null)
  const logoHeight = room * LOGO_SHAPE
  const gap = 20
  const top = LOWER_TOP + (CORNER_HEIGHT - logoHeight - gap - name.height) / 2
  p.logo(left, top, room, look.type)
  p.nord('RallyKat', left, top + logoHeight + gap, room, 60, look.type, { align: 'center' })
}

function printFront(p: Printer, card: Card) {
  const { ctx, look } = p
  p.box(0, 0, CARD_WIDTH, CARD_HEIGHT, look.ink)

  // The name runs over the edge between the photo and the sheet of ink below it.
  const nameWidth = RIGHT - LEFT - PAD * 2
  const lines = layOutName(card.name, nameWidth)
  const nameHeight = lines.reduce((sum, line) => sum + line.height + 12, -12)
  const nameTop = NAME_BOTTOM - nameHeight
  const edge = Math.round(nameTop + nameHeight / 2)
  const eachLine = (draw: (line: FittedLine & { height: number }, y: number) => void) => {
    let y = nameTop
    for (const line of lines) {
      draw(line, y)
      y += line.height + 12
    }
  }

  ctx.save()
  ctx.beginPath()
  ctx.rect(LEFT, TOP, RIGHT - LEFT, edge - TOP)
  ctx.clip()
  p.box(LEFT, TOP, RIGHT - LEFT, edge - TOP, look.window)
  // A black outline keeps the letters readable on any photo.
  eachLine((line, y) => p.nord(line.text, LEFT + PAD, y, nameWidth, line.height, '#000', { outline: 22 }))
  eachLine((line, y) => p.nord(line.text, LEFT + PAD, y, nameWidth, line.height, look.type))
  ctx.restore()

  ctx.save()
  ctx.beginPath()
  ctx.rect(LEFT, edge, RIGHT - LEFT, BOTTOM - edge)
  ctx.clip()
  eachLine((line, y) => p.nord(line.text, LEFT + PAD, y, nameWidth, line.height, look.typeOnInk))
  ctx.restore()

  // How they race, and what to search for.
  p.box(LEFT, STYLE_TOP, RIGHT - LEFT, LOWER_TOP - RULE - STYLE_TOP, look.black)
  const rowHeight = LOWER_TOP - RULE - STYLE_TOP
  const handle = `@${card.username}`
  if (card.style) {
    const handleWidth = p.small(handle, RIGHT - PAD, STYLE_TOP + rowHeight / 2 + 12, 34, look.small, { align: 'right', maxWidth: 380, minSize: 20 })
    const room = RIGHT - LEFT - PAD * 3 - handleWidth
    const style = p.nord(card.style, 0, 0, room, 46, null)
    p.nord(card.style, LEFT + PAD, STYLE_TOP + (rowHeight - style.height) / 2, room, 46, look.type)
  } else {
    const size = p.nord(handle, 0, 0, nameWidth, 46, null)
    p.nord(handle, LEFT + PAD, STYLE_TOP + (rowHeight - size.height) / 2, nameWidth, 46, look.type)
  }

  printCorner(p, card)
  printBrand(p)

  const { x, y, width, height } = BIKE_BOX
  p.box(x, y, width, height, look.black)
  // The bike and the room it's in are 3D, so the shader draws them.
  if (!card.build) p.pattern(card.seed, x, y, width, height, 9, look.pattern)

  const factsLeft = x + width + 20
  const factsRight = RIGHT - BRAND_WIDTH - 16
  const factHeight = height / Math.max(card.facts.length, 1)
  card.facts.forEach(({ label, value }, i) => {
    const top = y + i * factHeight
    if (i > 0) p.box(x + width, top - RULE / 2, RIGHT - BRAND_WIDTH - x - width, RULE, '#000')
    const room = factsRight - factsLeft
    // Three facts only leave room for a line each.
    const lines = card.facts.length < 3 ? p.wrap(value, 36, room) : [value]
    const middle = top + factHeight / 2 - (lines.length - 1) * 19
    p.small(label.toUpperCase(), factsLeft, middle - 12, 25, look.smallOnInk, { weight: 650, stretch: 'condensed' })
    lines.forEach((line, j) => p.small(line, factsLeft, middle + 26 + j * 38, 36, look.smallOnInk, { maxWidth: room, minSize: 23 }))
  })
  if (card.facts.length === 0) {
    p.pattern(`${card.seed}2`, x + width, y, RIGHT - BRAND_WIDTH - x - width, height, 7, look.black)
  }
}

function printBack(p: Printer, card: Card) {
  const { look } = p
  const width = RIGHT - LEFT
  p.box(0, 0, CARD_WIDTH, CARD_HEIGHT, look.ink)
  p.box(LEFT, TOP, width, BOTTOM - TOP, look.black)

  const footerTop = BOTTOM - 92
  const minRow = 60
  const maxRow = 84
  const numberRows = card.numbers.length === 0 ? [] : card.numbers.length <= 3 ? [card.numbers] : [
    card.numbers.slice(0, Math.ceil(card.numbers.length / 2)),
    card.numbers.slice(Math.ceil(card.numbers.length / 2)),
  ]
  const numberHeight = 176
  const heatCount = card.heats.reduce((sum, race) => sum + race.length, 0)
  const heatsHeight = heatCount > 0 ? 92 : 0

  // The name and number, small.
  const headerHeight = 112
  const number = p.nord(card.corner, 0, 0, 200, 52, null)
  p.nord(card.corner, RIGHT - PAD - 200, TOP + (headerHeight - number.height) / 2, 200, 52, look.type, { align: 'right' })
  const nameRoom = width - PAD * 3 - number.width
  const name = p.nord(card.name, 0, 0, nameRoom, 52, null)
  p.nord(card.name, LEFT + PAD, TOP + (headerHeight - name.height) / 2, nameRoom, 52, look.type)

  let y = TOP + headerHeight
  const fixed = numberRows.length * (numberHeight + RULE) + (heatsHeight ? heatsHeight + RULE : 0)
  const spare = footerTop - y - fixed
  const raceRows = Math.min(card.races.length, Math.max(1, Math.floor((spare - 300) / minRow)), 7)
  const leadRoom = Math.min(spare - raceRows * minRow - LEAD_LABEL - PAD, 330)
  const lead = p.nord(card.lead.value, 0, 0, width - PAD * 2, leadRoom, null)
  const leadHeight = LEAD_LABEL + lead.height + PAD
  // Whatever the big number leaves over goes to the races.
  const rowHeight = Math.min((spare - leadHeight) / Math.max(raceRows, 1), maxRow)

  // Their best number, as big as it goes.
  p.box(LEFT, y, width, leadHeight, look.ink)
  p.small(card.lead.label, LEFT + PAD, y + 50, 36, look.smallOnInk, { stretch: 'expanded', maxWidth: width - PAD * 2 })
  p.nord(card.lead.value, LEFT + PAD, y + LEAD_LABEL, width - PAD * 2, leadRoom, look.typeOnInk)
  y += leadHeight

  for (const row of numberRows) {
    const cell = width / row.length
    row.forEach(({ label, value, note }, i) => {
      const left = LEFT + i * cell
      if (i > 0) p.box(left - RULE / 2, y, RULE, numberHeight, look.ink)
      const room = cell - PAD * 2
      p.small(label, left + PAD, y + 44, 29, look.small, { stretch: 'expanded', maxWidth: room })
      p.nord(value, left + PAD, y + 62, room, 62, look.type)
      if (note) p.small(note, left + PAD, y + 156, 25, look.small, { weight: 600, maxWidth: room })
    })
    y += numberHeight
    p.box(LEFT, y, width, RULE, look.ink)
    y += RULE
  }

  if (heatsHeight) {
    // One mark a heat: solid when they won, hollow when they lost.
    const gap = 20
    const label = p.small('Heats', LEFT + PAD, y + heatsHeight / 2 + 10, 29, look.small, { stretch: 'expanded' })
    const from = LEFT + PAD * 2 + label
    const races = card.heats.filter((race) => race.length > 0)
    const mark = Math.min(46, (RIGHT - PAD - from - gap * (races.length - 1)) / heatCount)
    let x = RIGHT - PAD - mark * heatCount - gap * (races.length - 1)
    for (const race of races) {
      for (const won of race) {
        const side = mark * 0.8
        p.box(x + mark - side, y + 22, side, heatsHeight - 44, look.type)
        const line = Math.min(6, side / 4)
        if (!won) p.box(x + mark - side + line, y + 22 + line, side - line * 2, heatsHeight - 44 - line * 2, look.black)
        x += mark
      }
      x += gap
    }
    y += heatsHeight
    p.box(LEFT, y, width, RULE, look.ink)
    y += RULE
  }

  for (const race of card.races.slice(0, raceRows)) {
    const result = p.small(race.result, RIGHT - PAD, y + rowHeight / 2 + 12, 34, look.small, { stretch: 'expanded', align: 'right' })
    p.small(race.name, LEFT + PAD, y + rowHeight / 2 + 12, 34, look.small, { weight: 600, maxWidth: width - PAD * 3 - result })
    y += rowHeight
  }

  if (footerTop - y > 40) p.pattern(card.seed, LEFT, y, width, footerTop - y, 11, look.pattern)

  p.box(LEFT, footerTop, width, BOTTOM - footerTop, look.ink)
  p.logo(LEFT + PAD - 4, footerTop + 11, 70, look.typeOnInk)
  p.small(`rallykat.nyc/u/${card.username}`, RIGHT - PAD, footerTop + 58, 36, look.smallOnInk, {
    stretch: 'expanded',
    align: 'right',
    maxWidth: width - PAD * 3 - 80,
    minSize: 24,
  })
}

/** The photo, or their emoji or initials on a pattern when there isn't one. */
function printPhoto(p: Printer, card: Card, photo: ImageBitmap | null) {
  const { ctx, look } = p
  const { width, height } = PHOTO_BOX
  p.box(0, 0, width, height, '#000')
  if (photo) {
    const scale = Math.max(width / photo.width, height / photo.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(photo, (width - photo.width * scale) / 2, 0, photo.width * scale, photo.height * scale)
    return
  }
  p.pattern(card.seed, 0, 0, width, height, 9, look.ink)
  if (card.emoji) {
    ctx.font = `520px ${p.fonts.text}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(card.emoji, width / 2, height * 0.43)
  }
}

export function printCard(card: Card, photo: ImageBitmap | null, fonts: Fonts): CardArt {
  const ink = print(card.ink)
  const side = (draw: (p: Printer, card: Card) => void, look: Look) => {
    const { canvas, ctx } = makeCanvas(CARD_WIDTH, CARD_HEIGHT, DETAIL)
    draw(new Printer(ctx, look, fonts), card)
    return canvas
  }
  const behind = makeCanvas(PHOTO_BOX.width, PHOTO_BOX.height, 1)
  printPhoto(new Printer(behind.ctx, ink, fonts), card, photo)
  return {
    front: side(printFront, ink),
    frontMask: side(printFront, MASK),
    back: side(printBack, ink),
    backMask: side(printBack, MASK),
    photo: behind.canvas,
  }
}

/** What the card lies on. */
export function printBackdrop(card: Card, shape: Shape, fonts: Fonts): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(shape.width, shape.height, 1)
  const p = new Printer(ctx, print(card.ink), fonts)
  p.box(0, 0, shape.width, shape.height, '#000')
  p.pattern(card.seed, 0, 0, shape.width, shape.height, 9, darken(card.ink, 0.42))
  return canvas
}
