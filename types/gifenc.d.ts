// gifenc doesn't come with types. These are the parts the rider cards use.
declare module 'gifenc' {
  export type Palette = number[][]

  export function quantize(pixels: Uint8Array | Uint8ClampedArray, maxColors: number, options?: { format?: 'rgb565' | 'rgb444' }): Palette
  export function applyPalette(pixels: Uint8Array | Uint8ClampedArray, palette: Palette): Uint8Array

  export function GIFEncoder(): {
    writeFrame: (
      index: Uint8Array,
      width: number,
      height: number,
      options: {
        palette: Palette
        /** In milliseconds. */
        delay: number
        transparent?: boolean
        transparentIndex?: number
        dispose?: number
      },
    ) => void
    finish: () => void
    bytes: () => Uint8Array
  }
}
