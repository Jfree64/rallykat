'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { PRINT_TONES } from '../acid/LinePrint'
import { isStill } from '../acid/motion'
import { animateWhileVisible, createPainter, toRgb, trackPointer, WARP } from '../acid/webgl'
import s from './index.module.css'

type Props = {
  /** Null until the video has started. */
  videoRef: RefObject<HTMLVideoElement | null>
  poster?: string
  /** 0–1, from the Studio's "Video dimming". */
  dim: number
  /** 0–1, how far the lines show over the plain tones. */
  lines: number
}

// The same print as LinePrint, which can't have the pointer dragged through it: lines that get
// thicker where the picture is lighter. The video is small and heavily compressed, and the contrast
// brings out the compression's square blocks, so flat areas are smoothed first, leaving edges alone.
const FRAGMENT = `#version 300 es
precision highp float;
${WARP}
uniform sampler2D uPicture;
uniform vec2 uPictureSize;
uniform float uPitch;
uniform float uLines;
uniform float uLight;
uniform vec3 uInk;
out vec4 outColor;

const float TONES[9] = float[9](${PRINT_TONES.map((tone) => tone.toFixed(2)).join(', ')});

float tone(float light) {
  float x = clamp(light, 0.0, 1.0) * 8.0;
  int i = int(min(floor(x), 7.0));
  return mix(TONES[i], TONES[i + 1], x - float(i));
}

// The square root spreads out the darks, where the blocks are.
float light(vec2 uv) {
  return sqrt(dot(texture(uPicture, uv).rgb, vec3(0.5, 0.4, 0.1)));
}

void main() {
  float aspect = uSize.x / uSize.y;
  float pictureAspect = uPictureSize.x / uPictureSize.y;
  float fromTop = uSize.y - gl_FragCoord.y;
  vec2 p = push(vec2(gl_FragCoord.x, fromTop) / uSize.y);
  vec2 uv = vec2(p.x / aspect, p.y);
  if (aspect > pictureAspect) uv.y = (uv.y - 0.5) * pictureAspect / aspect + 0.5;
  else uv.x = (uv.x - 0.5) * aspect / pictureAspect + 0.5;

  float here = light(uv);
  float smoothed = here;
  float total = 1.0;
  float around = 0.0;
  for (int i = 0; i < 28; i++) {
    float angle = float(i) * 2.39996;
    float reach = sqrt((float(i) + 0.5) / 28.0);
    vec2 way = reach * vec2(cos(angle) / pictureAspect, sin(angle));
    float near = light(uv + way * 0.018);
    float alike = (near - here) / 0.075;
    float weight = exp(-alike * alike - reach * reach);
    smoothed += near * weight;
    total += weight;
    if (i % 2 == 0) around += light(uv + way * 0.08);
  }
  smoothed /= total;
  // Compared with what's around it, so riders stand out from a background the same gray.
  smoothed = max(smoothed + 0.5 * (smoothed - around / 14.0), 0.0);

  float print = tone(smoothed * smoothed) * uLight;
  float stripe = 0.863 * abs(fract(fromTop / uPitch) * 2.0 - 1.0);
  float lined = clamp((0.5 * print + 0.5 * stripe - 0.5) * 14.0 + 0.5, 0.0, 1.0);
  outColor = vec4(uInk * mix(min(print, 1.0), lined, uLines), 1.0);
}`

/** Says when a video has a new frame to print. There are fewer of them than there are screen refreshes. */
function watchFrames(video: HTMLVideoElement) {
  // Until the first one's reported, every refresh counts. Older browsers never report any.
  let reports = false
  let isNew = true
  const onFrame = () => {
    reports = true
    isNew = true
    request = video.requestVideoFrameCallback(onFrame)
  }
  let request = video.requestVideoFrameCallback?.(onFrame)

  return {
    video,
    /** True once per frame. */
    take() {
      const taken = isNew
      isNew = !reports
      return taken
    },
    dispose: () => video.cancelVideoFrameCallback?.(request),
  }
}

/** Prints the video in one ink (--print-ink). If the picture can't be read (no WebGL, or another domain), the plain one stays. */
export default function AcidCanvas({ videoRef, poster, dim, lines }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const painter = createPainter(canvas, FRAGMENT)
    if (!painter) return
    const { gl, uniform } = painter
    const pointer = trackPointer(canvas)
    let hasPicture = false
    let frames: ReturnType<typeof watchFrames> | null = null

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
    const style = getComputedStyle(canvas)
    gl.uniform3fv(uniform('uInk'), toRgb(style.getPropertyValue('--print-ink').trim() || '#fff'))
    gl.uniform1f(uniform('uLines'), lines)
    // 40, the Studio's default, is LinePrint's own brightness.
    gl.uniform1f(uniform('uLight'), (1 - dim) / 0.6)
    let width = 0
    let height = 0
    // Whether the canvas shows an older picture or size.
    let stale = true

    const upload = (picture: TexImageSource, width: number, height: number) => {
      stale = true
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture)
        gl.uniform2f(uniform('uPictureSize'), width, height)
        hasPicture = true
      } catch {
        // A picture from a domain that doesn't allow it.
      }
    }

    const loop = animateWhileVisible(canvas, () => {
      const video = videoRef.current
      // HeroVideo swaps the video for another one if it doesn't load with CORS.
      if (video !== (frames?.video ?? null)) {
        frames?.dispose()
        frames = video && watchFrames(video)
      }
      if (video && video.readyState >= 2 && video.crossOrigin && !video.paused && frames?.take()) {
        upload(video, video.videoWidth, video.videoHeight)
      }
      if (!hasPicture || !painter.resize(2)) return
      if (width !== canvas.width || height !== canvas.height) {
        width = canvas.width
        height = canvas.height
        gl.uniform1f(uniform('uPitch'), (parseFloat(style.getPropertyValue('--print-pitch')) || 3) * (width / canvas.clientWidth))
        stale = true
      }
      pointer.settle()
      const { x, y, vx, vy } = pointer.state
      // Printing the same picture again is a lot of work for nothing. When motion is off this only runs
      // when something changed.
      if (!stale && Math.hypot(vx, vy) < 0.0001 && !isStill()) return
      gl.uniform4f(uniform('uPointer'), x, y, vx, vy)
      painter.draw()
      stale = false
      canvas.dataset.ready = ''
    })

    const image = poster ? new Image() : null
    if (image && poster) {
      image.crossOrigin = 'anonymous'
      image.onload = () => {
        if (!hasPicture) upload(image, image.naturalWidth, image.naturalHeight)
        loop.refresh()
      }
      // A different address from the <img>'s, which the browser caches without the CORS headers.
      image.src = `${poster}&acid`
    }

    const stop = () => {
      if (image) image.onload = null
      frames?.dispose()
      loop.dispose()
      pointer.dispose()
    }
    // Phones take WebGL back when memory runs short. LinePrint is still there underneath.
    const onLost = () => {
      stop()
      delete canvas.dataset.ready
    }
    canvas.addEventListener('webglcontextlost', onLost)

    return () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      stop()
      painter.dispose()
    }
  }, [videoRef, poster, dim, lines])

  return <canvas ref={ref} className={s.acid} aria-hidden="true" />
}
