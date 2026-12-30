// Instagram's sizes, in pixels.

export interface Shape {
  value: 'story' | 'post'
  label: string
  width: number
  height: number
  cardWidth: number
  /** How far down the middle of the card is. */
  cardMiddle: number
}

export const SHAPES: readonly [Shape, Shape] = [
  // Instagram's buttons cover about 250 pixels at the top and 340 at the bottom, so the card sits between
  // them, with room for a link sticker under it.
  { value: 'story', label: 'Story', width: 1080, height: 1920, cardWidth: 880, cardMiddle: 900 },
  // Halfway through a flip the near edge is almost a fifth taller than the card, and still has to fit.
  { value: 'post', label: 'Post', width: 1080, height: 1350, cardWidth: 800, cardMiddle: 675 },
]
