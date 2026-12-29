// Client-side image resizing/compression for profile uploads. Browser only.

export const MAX_SOURCE_BYTES = 20 * 1024 * 1024
// Matches the profile-images bucket's file_size_limit.
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

export type ResizeOptions =
  | { mode: 'cover'; size: number } // center-crop to a size×size square
  | { mode: 'contain'; maxEdge: number } // fit within maxEdge on the long side

export interface ResizedImage {
  blob: Blob
  type: 'image/webp' | 'image/jpeg'
  ext: 'webp' | 'jpg'
  width: number
  height: number
}

// Errors with messages that are safe to show to the user.
export class ImageResizeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImageResizeError'
  }
}

const WEBP_QUALITY = 0.82
const JPEG_QUALITY = 0.85
// Tried in order if the first encode is somehow over the bucket limit.
const FALLBACK_QUALITIES = [0.7, 0.55]

export interface DecodedImage {
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}

async function decode(file: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // Fall through to <img> decoding (older Safari, or formats only <img> understands).
    }
  }

  const url = URL.createObjectURL(file)
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  try {
    await img.decode()
  } catch {
    URL.revokeObjectURL(url)
    throw new ImageResizeError("We couldn't read that image. Try a JPG, PNG or WebP.")
  }
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    close: () => URL.revokeObjectURL(url),
  }
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new ImageResizeError("Your browser couldn't process that image.")
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  return { canvas, ctx }
}

// iOS Safari caps total canvas memory; zero out canvases we're done with.
export function release(canvas: HTMLCanvasElement) {
  canvas.width = 0
  canvas.height = 0
}

// Draws a source rect into a dw×dh canvas, halving in steps for large
// downscales so the result stays sharp instead of aliased.
export function drawScaled(
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
): HTMLCanvasElement {
  let current: CanvasImageSource = source
  let currentCanvas: HTMLCanvasElement | null = null
  let x = sx
  let y = sy
  let w = sw
  let h = sh

  while (w / 2 >= dw && h / 2 >= dh) {
    const nw = Math.round(w / 2)
    const nh = Math.round(h / 2)
    const step = createCanvas(nw, nh)
    step.ctx.drawImage(current, x, y, w, h, 0, 0, nw, nh)
    if (currentCanvas) release(currentCanvas)
    current = currentCanvas = step.canvas
    x = 0
    y = 0
    w = nw
    h = nh
  }

  const out = createCanvas(dw, dh)
  out.ctx.drawImage(current, x, y, w, h, 0, 0, dw, dh)
  if (currentCanvas) release(currentCanvas)
  return out.canvas
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

// WebP where the browser can encode it; Safari silently returns PNG for
// unsupported types, so fall back to JPEG there.
async function encode(canvas: HTMLCanvasElement): Promise<Pick<ResizedImage, 'blob' | 'type' | 'ext'>> {
  let type: ResizedImage['type'] = 'image/webp'
  let blob = await toBlob(canvas, type, WEBP_QUALITY)
  if (!blob || blob.type !== 'image/webp') {
    type = 'image/jpeg'
    blob = await toBlob(canvas, type, JPEG_QUALITY)
  }
  for (const quality of FALLBACK_QUALITIES) {
    if (!blob || blob.size <= MAX_UPLOAD_BYTES) break
    blob = await toBlob(canvas, type, quality)
  }
  if (!blob || blob.type !== type) {
    throw new ImageResizeError("Your browser couldn't compress that image.")
  }
  return { blob, type, ext: type === 'image/webp' ? 'webp' : 'jpg' }
}

/** Checks and decodes a picked file. Call `close` when you're done with it. */
export async function openImage(file: File): Promise<DecodedImage> {
  // Some platforms report an empty type for HEIC etc.; let the decoder decide then.
  if (file.type && !file.type.startsWith('image/')) {
    throw new ImageResizeError('That file isn’t an image.')
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new ImageResizeError('That image is over 20 MB. Try a smaller one.')
  }

  const image = await decode(file)
  if (!image.width || !image.height) {
    image.close()
    throw new ImageResizeError("We couldn't read that image.")
  }
  return image
}

export async function resizeImage(file: File, options: ResizeOptions): Promise<ResizedImage> {
  const image = await openImage(file)
  let canvas: HTMLCanvasElement | null = null
  try {
    const { width, height } = image
    let sx = 0
    let sy = 0
    let sw = width
    let sh = height
    let dw: number
    let dh: number

    if (options.mode === 'cover') {
      const side = Math.min(width, height)
      sx = Math.round((width - side) / 2)
      sy = Math.round((height - side) / 2)
      sw = side
      sh = side
      dw = dh = Math.min(options.size, side)
    } else {
      const scale = Math.min(1, options.maxEdge / Math.max(width, height))
      dw = Math.max(1, Math.round(width * scale))
      dh = Math.max(1, Math.round(height * scale))
    }

    canvas = drawScaled(image.source, sx, sy, sw, sh, dw, dh)
    const encoded = await encode(canvas)
    if (encoded.blob.size > MAX_UPLOAD_BYTES) {
      throw new ImageResizeError('That image is still over 5 MB after compressing. Try a smaller one.')
    }
    return { ...encoded, width: dw, height: dh }
  } finally {
    if (canvas) release(canvas)
    image.close()
  }
}
