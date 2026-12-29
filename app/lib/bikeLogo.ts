// Shrinks a picture into a logo for the 3D bike. Browser only.

import { LOGO_LIMITS, isBikeLogo } from './bike'
import { ImageResizeError, drawScaled, openImage, release } from './imageResize'

const WORK_SIZE = 768 // Big enough to find the edges in, small enough to be quick.
// How different a pixel is from the background, out of 255, before it starts to show and before it's solid.
const BACKGROUND_FUZZ = 24
const BACKGROUND_FADE = 72
// Tried in order until one is short enough. Only photos should need more than the first.
const ATTEMPTS = [
  { shrink: 1, levels: 16 },
  { shrink: 1, levels: 8 },
  { shrink: 0.75, levels: 8 },
  { shrink: 0.5, levels: 6 },
]

/** A PNG of at most 96×16 pixels, as a data: URL. Usually well under 1 KB. */
export async function makeBikeLogo(file: File): Promise<string> {
  const image = await openImage(file)
  const canvases: HTMLCanvasElement[] = []
  try {
    const scale = Math.min(1, WORK_SIZE / Math.max(image.width, image.height))
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))
    const work = drawScaled(image.source, 0, 0, image.width, image.height, width, height)
    canvases.push(work)

    const ctx = work.getContext('2d')!
    const picture = ctx.getImageData(0, 0, width, height)
    const cutOut = new ImageData(new Uint8ClampedArray(picture.data), width, height)
    // A picture that's all background is a swatch, so leave it be.
    if (removeBackground(cutOut) && findEdges(cutOut)) ctx.putImageData(cutOut, 0, 0)
    const edges = findEdges(ctx.getImageData(0, 0, width, height))
    if (!edges) throw new ImageResizeError('That image is blank.')

    const fit = Math.min(1, LOGO_LIMITS.width / edges.width, LOGO_LIMITS.height / edges.height)
    for (const { shrink, levels } of ATTEMPTS) {
      const w = Math.max(1, Math.round(edges.width * fit * shrink))
      const h = Math.max(1, Math.round(edges.height * fit * shrink))
      const small = drawScaled(work, edges.x, edges.y, edges.width, edges.height, w, h)
      canvases.push(small)
      const smallCtx = small.getContext('2d')!
      const pixels = smallCtx.getImageData(0, 0, w, h)
      posterize(pixels, levels)
      smallCtx.putImageData(pixels, 0, 0)
      const url = small.toDataURL('image/png')
      if (isBikeLogo(url)) return url
    }
    throw new ImageResizeError('That image is too detailed for a logo. Try a simpler one.')
  } finally {
    canvases.forEach(release)
    image.close()
  }
}

/** Clears the background if all four corners are the same solid color, like a logo on a white JPG. */
function removeBackground({ data, width, height }: ImageData): boolean {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map((i) => data.slice(i * 4, i * 4 + 4))
  const [first] = corners
  const same = corners.every((c) => c[3] > 250 && c.every((v, i) => Math.abs(v - first[i]) <= 12))
  if (!same) return false
  for (let i = 0; i < data.length; i += 4) {
    const difference = Math.max(...[0, 1, 2].map((k) => Math.abs(data[i + k] - first[k])))
    const alpha = Math.min(1, Math.max(0, (difference - BACKGROUND_FUZZ) / (BACKGROUND_FADE - BACKGROUND_FUZZ)))
    // Take the background back out of the soft edges, so they don't leave a halo.
    for (let k = 0; k < 3 && alpha > 0; k++) data[i + k] = first[k] + (data[i + k] - first[k]) / alpha
    data[i + 3] *= alpha
  }
  return true
}

/** The part that isn't see-through, or null if there's nothing. */
function findEdges({ data, width, height }: ImageData) {
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 32) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

/** Fewer different colors make a much smaller PNG. */
function posterize({ data }: ImageData, levels: number) {
  const snap = (value: number, steps: number) => Math.round((Math.round((value / 255) * steps) / steps) * 255)
  for (let i = 0; i < data.length; i += 4) {
    data[i + 3] = snap(data[i + 3], 4)
    for (let k = 0; k < 3; k++) data[i + k] = data[i + 3] ? snap(data[i + k], levels - 1) : 0
  }
}
