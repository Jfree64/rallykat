import type { BikeScene } from '../Bike/BikeScene'
import { liquidShape } from '../acid/liquidPath'
import { createPainter } from '../acid/webgl'
import { BIKE_BOX, CARD_HEIGHT, CARD_WIDTH, PHOTO_BOX, type CardArt } from './art'
import type { Card } from './card'
import type { Pose } from './loop'
import { CARD_SHADER } from './shader'
import type { Shape } from './shapes'

export interface CardScene {
  /** Draws right away, at a size in pixels. Copy the canvas before doing anything else, or it's empty. */
  draw: (pose: Pose, width: number, height: number) => void
  setShape: (shape: Shape, backdrop: HTMLCanvasElement) => void
  setBike: (bike: BikeScene, restAngle: number) => void
  dispose: () => void
}

/** The bike in art pixels, 3:2 like its box. */
export const BIKE_PIXELS = { width: 288, height: 192 }

// Stirred less than the printed pattern. All the way puts a hard crease through the photo.
const FOIL_TWIST = 0.6

/** How strong the lines in the bike's room are, next to the rider's color. */
const ROOM_INK = 0.3

/** A hex color as linear light, from 0 to 1. */
function linear(hex: string): number[] {
  const n = parseInt(hex.slice(1), 16)
  return [16, 8, 0].map((shift) => {
    const c = ((n >> shift) & 255) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
}

const UNITS = { uBackdrop: 0, uFront: 1, uBack: 2, uFrontMask: 3, uBackMask: 4, uPhoto: 5, uBike: 6 } as const

/** Null without WebGL 2. */
export function createCardScene(canvas: HTMLCanvasElement, art: CardArt, card: Card): CardScene | null {
  const painter = createPainter(canvas, CARD_SHADER)
  if (!painter) return null
  const { gl, uniform } = painter
  const anisotropic = gl.getExtension('EXT_texture_filter_anisotropic')

  const textures = Object.entries(UNITS).map(([name, unit]) => {
    const texture = gl.createTexture()
    gl.uniform1i(uniform(name), unit)
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    return texture
  })

  function upload(unit: number, image: HTMLCanvasElement, format: GLenum) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.texImage2D(gl.TEXTURE_2D, 0, format, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    // Keeps the print sharp while the card leans.
    if (anisotropic) gl.texParameterf(gl.TEXTURE_2D, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, 8)
  }

  upload(UNITS.uFront, art.front, gl.SRGB8_ALPHA8)
  upload(UNITS.uBack, art.back, gl.SRGB8_ALPHA8)
  upload(UNITS.uPhoto, art.photo, gl.SRGB8_ALPHA8)
  upload(UNITS.uFrontMask, art.frontMask, gl.RGBA8)
  upload(UNITS.uBackMask, art.backMask, gl.RGBA8)

  const { whirls, slope } = liquidShape(card.seed, CARD_WIDTH, CARD_HEIGHT)
  gl.uniform4fv(uniform('uWhirls'), whirls.flatMap(({ x, y, turn, reach }) => [x, y, turn * FOIL_TWIST, reach]))
  gl.uniform1f(uniform('uSlope'), slope)
  gl.uniform4f(uniform('uPhotoBox'), PHOTO_BOX.x, PHOTO_BOX.y, PHOTO_BOX.width, PHOTO_BOX.height)
  gl.uniform4f(uniform('uBikeBox'), BIKE_BOX.x, BIKE_BOX.y, BIKE_BOX.width, BIKE_BOX.height)
  gl.uniform2f(uniform('uBikeSize'), 0, 0)
  const [r, g, b] = card.build ? linear(card.ink) : [0, 0, 0]
  gl.uniform3f(uniform('uRoom'), r * ROOM_INK, g * ROOM_INK, b * ROOM_INK)

  let bike: { scene: BikeScene; rest: number; shown: number | null } | null = null

  function showBike(angle: number) {
    if (!bike || (bike.shown !== null && Math.abs(bike.shown - angle) < 0.002)) return
    bike.shown = angle
    const picture = bike.scene.shoot(bike.rest + angle)
    gl.activeTexture(gl.TEXTURE0 + UNITS.uBike)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  }

  return {
    draw(pose, width, height) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      const facingBack = Math.cos(pose.turn) < 0
      if (!facingBack) showBike(pose.bike)
      gl.viewport(0, 0, width, height)
      gl.uniform2f(uniform('uSize'), width, height)
      // Upright axis first, then the lean toward the top or bottom.
      const [sy, cy] = [Math.sin(pose.turn + pose.leanX), Math.cos(pose.turn + pose.leanX)]
      const [sx, cx] = [Math.sin(-pose.leanY), Math.cos(-pose.leanY)]
      gl.uniformMatrix3fv(uniform('uTurn'), false, [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy])
      gl.uniform1f(uniform('uLift'), pose.lift)
      gl.uniform2f(uniform('uLight'), pose.lightX, pose.lightY)
      gl.uniform1f(uniform('uShine'), pose.shine)
      painter.draw()
    },
    setShape(shape, backdrop) {
      const unit = shape.cardWidth / CARD_WIDTH
      gl.uniform2f(uniform('uStage'), shape.width / unit, shape.height / unit)
      gl.uniform2f(uniform('uCenter'), shape.width / 2 / unit, shape.cardMiddle / unit)
      upload(UNITS.uBackdrop, backdrop, gl.SRGB8_ALPHA8)
    },
    setBike(scene, rest) {
      bike = { scene, rest, shown: null }
      gl.uniform2f(uniform('uBikeSize'), BIKE_PIXELS.width, BIKE_PIXELS.height)
      gl.uniform1f(uniform('uBikeFloor'), scene.floorLine())
    },
    dispose() {
      textures.forEach((texture) => gl.deleteTexture(texture))
      painter.dispose()
    },
  }
}
