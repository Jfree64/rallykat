'use client'

import { useEffect, useRef, useState } from 'react'
import LiquidPattern from './LiquidPattern'
import { animateWhileVisible, createPainter, toRgb, trackPointer, WARP } from './webgl'
import s from './Liquid.module.css'

type Props = {
  /** Set in Nord and repeated down the panel. Leave it out for a checkered flag. */
  text?: string
  /** Rows of text or checks from top to bottom. */
  rows?: number
  /** 0 is flat, 1 is well stirred. */
  amount?: number
  /** Different numbers swirl in different places. */
  seed?: number
  className?: string
}

const FRAGMENT = `#version 300 es
precision highp float;
${WARP}
uniform float uRows;
uniform float uAmount;
uniform float uIsText;
uniform float uTextAspect;
uniform sampler2D uText;
uniform vec3 uInk;
uniform vec3 uPaper;
out vec4 outColor;

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uSize.y;
  p = liquify(push(p), uAmount) * uRows;
  float ink;
  if (uIsText > 0.5) {
    float row = floor(p.y);
    vec2 uv = vec2((p.x + mod(row, 2.0) * uTextAspect * 0.37) / uTextAspect, p.y);
    float value = textureGrad(uText, fract(uv), dFdx(vec2(p.x / uTextAspect, p.y)), dFdy(vec2(p.x / uTextAspect, p.y))).r;
    float edge = clamp(fwidth(value), 0.02, 0.5);
    ink = smoothstep(0.5 - edge, 0.5 + edge, value);
  } else {
    float value = sin(p.x * 3.14159265) * sin(p.y * 3.14159265);
    float edge = max(fwidth(value), 0.0001) * 0.75;
    ink = smoothstep(-edge, edge, value);
  }
  outColor = vec4(mix(uPaper, uInk, ink), 1.0);
}`

function drawText(text: string, family: string): { canvas: HTMLCanvasElement; aspect: number } {
  const height = 256
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: false })!
  const font = `${Math.round((height * 0.9) / 0.714)}px ${family}`
  context.font = font
  const label = text.toUpperCase()
  const gap = height * 0.22
  canvas.width = Math.min(4096, Math.ceil(context.measureText(label).width + gap))
  canvas.height = height
  context.fillStyle = '#000'
  context.fillRect(0, 0, canvas.width, height)
  context.font = font
  context.fillStyle = '#fff'
  context.fillText(label, gap / 2, height * 0.95)
  return { canvas, aspect: canvas.width / height }
}

/** Type or a checkered flag, stirred like paint. Drag the pointer through it. Colors come from --ink and --bg. */
export default function Liquid({ text, rows = 8, amount = 1, seed = 1, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  // There's no WebGL, or the browser took it back, as phones do when memory runs short.
  const [unsupported, setUnsupported] = useState(false)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const painter = createPainter(canvas, FRAGMENT)
    if (!painter) {
      setUnsupported(true)
      return
    }
    const { gl, uniform } = painter
    const pointer = trackPointer(canvas)
    let disposed = false
    let ready = !text

    const style = getComputedStyle(canvas)
    gl.uniform3fv(uniform('uInk'), toRgb(style.getPropertyValue('--ink').trim() || '#fff'))
    gl.uniform3fv(uniform('uPaper'), toRgb(style.getPropertyValue('--liquid-paper').trim() || '#000'))
    gl.uniform1f(uniform('uSeed'), seed)
    gl.uniform1f(uniform('uAmount'), amount)
    gl.uniform1f(uniform('uRows'), rows)
    gl.uniform1f(uniform('uIsText'), text ? 1 : 0)

    const loop = animateWhileVisible(canvas, (time) => {
      if (!ready || !painter.resize()) return
      pointer.settle()
      const { x, y, vx, vy } = pointer.state
      gl.uniform4f(uniform('uPointer'), x, y, vx, vy)
      gl.uniform1f(uniform('uTime'), time)
      painter.draw()
      canvas.dataset.ready = ''
    })

    if (text) {
      const family = style.getPropertyValue('--font-display').trim() || 'sans-serif'
      document.fonts
        .load(`64px ${family}`, text)
        .catch(() => [])
        .then(() => {
          if (disposed) return
          const { canvas: image, aspect } = drawText(text, family)
          gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image)
          gl.generateMipmap(gl.TEXTURE_2D)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
          // Without it, type that's stretched one way gets sawtooth edges.
          const anisotropic = gl.getExtension('EXT_texture_filter_anisotropic')
          if (anisotropic) {
            const most = gl.getParameter(anisotropic.MAX_TEXTURE_MAX_ANISOTROPY_EXT)
            gl.texParameterf(gl.TEXTURE_2D, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, most)
          }
          gl.uniform1f(uniform('uTextAspect'), aspect)
          ready = true
          loop.refresh()
        })
    }

    const onLost = () => setUnsupported(true)
    canvas.addEventListener('webglcontextlost', onLost)

    return () => {
      disposed = true
      canvas.removeEventListener('webglcontextlost', onLost)
      loop.dispose()
      pointer.dispose()
      painter.dispose()
    }
  }, [text, rows, amount, seed, unsupported])

  if (unsupported) {
    return <LiquidPattern seed={text ?? String(seed)} width={600} height={800} className={className ? `${s.still} ${className}` : s.still} />
  }

  // A context can't be reused once it's been lost, so each setup gets its own canvas.
  return (
    <canvas
      key={`${text}-${rows}-${amount}-${seed}`}
      ref={ref}
      className={className ? `${s.liquid} ${className}` : s.liquid}
      aria-hidden="true"
    />
  )
}
