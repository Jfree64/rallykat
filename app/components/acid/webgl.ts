import { isStill, onStillChange } from './motion'

// The little bit of WebGL 2 that Liquid and AcidCanvas share: one program drawn over the whole canvas.

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

// Both kinds of picture bend the same way. `p` has the canvas height as 1 unit, y down.
export const WARP = `
uniform vec2 uSize;
uniform float uTime;
uniform vec4 uPointer; // xy: position, zw: velocity
uniform float uSeed;

vec2 twirl(vec2 p, vec2 center, float angle, float reach) {
  vec2 d = p - center;
  float a = angle * exp(-dot(d, d) / (reach * reach));
  float s = sin(a), c = cos(a);
  return center + mat2(c, s, -s, c) * d;
}

float hash(float n) { return fract(sin(n * 127.1 + uSeed * 311.7) * 43758.5453); }

vec2 push(vec2 p) {
  vec2 d = p - uPointer.xy;
  return p - uPointer.zw * exp(-dot(d, d) / 0.045);
}

vec2 liquify(vec2 p, float amount) {
  float aspect = uSize.x / uSize.y;
  for (int i = 0; i < 5; i++) {
    float n = float(i);
    vec2 center = vec2(hash(n) * aspect, 0.1 + 0.8 * hash(n + 9.0));
    center += 0.07 * vec2(sin(uTime * 0.31 + n * 2.1), cos(uTime * 0.23 + n * 1.7));
    float turn = (hash(n + 21.0) > 0.5 ? 1.0 : -1.0) * (1.6 + 1.7 * hash(n + 33.0));
    p = twirl(p, center, turn * amount * (0.85 + 0.15 * sin(uTime * 0.4 + n)), 0.13 + 0.17 * hash(n + 45.0));
  }
  p += amount * 0.035 * vec2(sin(p.y * 6.0 + uTime * 0.5), cos(p.x * 5.0 - uTime * 0.4));
  return p;
}
`

export interface Painter {
  gl: WebGL2RenderingContext
  uniform: (name: string) => WebGLUniformLocation | null
  /** Matches the canvas to its box. Returns false when there's nothing to draw on. */
  resize: (maxRatio?: number) => boolean
  draw: () => void
  dispose: () => void
}

export function createPainter(canvas: HTMLCanvasElement, fragment: string): Painter | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' })
  if (!gl) return null

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    return shader
  }
  const program = gl.createProgram()!
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (!gl.isContextLost()) {
      const logs = gl.getAttachedShaders(program)?.map((shader) => gl.getShaderInfoLog(shader))
      console.error('Shader failed:', gl.getProgramInfoLog(program), logs)
    }
    return null
  }
  gl.useProgram(program)
  gl.bindVertexArray(gl.createVertexArray())

  const locations = new Map<string, WebGLUniformLocation | null>()
  const uniform = (name: string) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name))
    return locations.get(name)!
  }

  return {
    gl,
    uniform,
    resize(maxRatio = 1.5) {
      const ratio = Math.min(window.devicePixelRatio || 1, maxRatio)
      const width = Math.round(canvas.clientWidth * ratio)
      const height = Math.round(canvas.clientHeight * ratio)
      if (!width || !height) return false
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      gl.viewport(0, 0, width, height)
      gl.uniform2f(uniform('uSize'), width, height)
      return true
    },
    draw: () => gl.drawArrays(gl.TRIANGLES, 0, 3),
    dispose() {
      gl.deleteProgram(program)
      // Browsers only keep so many contexts. Wait a tick, since Strict Mode sets up the same canvas twice.
      setTimeout(() => {
        if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext()
      })
    },
  }
}

/** Follows the pointer with some lag, so the picture smears and then settles. */
export function trackPointer(element: HTMLElement) {
  const state = { x: 0, y: 0, vx: 0, vy: 0 }
  let last: { x: number; y: number } | null = null

  const onMove = (e: PointerEvent) => {
    const box = element.getBoundingClientRect()
    if (!box.height) return
    const x = (e.clientX - box.left) / box.height
    const y = (e.clientY - box.top) / box.height
    // While it's still there's no loop to settle the smear.
    if (last && !isStill()) {
      state.vx = Math.max(-0.35, Math.min(0.35, state.vx + (x - last.x) * 0.9))
      state.vy = Math.max(-0.35, Math.min(0.35, state.vy + (y - last.y) * 0.9))
    }
    last = { x, y }
    state.x = x
    state.y = y
  }
  const onLeave = () => {
    last = null
  }

  element.addEventListener('pointermove', onMove, { passive: true })
  element.addEventListener('pointerleave', onLeave)
  return {
    state,
    settle() {
      const left = isStill() ? 0 : 0.93
      state.vx *= left
      state.vy *= left
    },
    dispose() {
      element.removeEventListener('pointermove', onMove)
      element.removeEventListener('pointerleave', onLeave)
    },
  }
}

/** Runs `frame` while the element is on screen and the tab is visible. When motion is off it runs once per change. */
export function animateWhileVisible(element: HTMLElement, frame: (seconds: number) => void) {
  let onScreen = false
  let id = 0
  // A fixed head start, so the first frame is already well mixed.
  let clock = 8
  let previous = 0

  const loop = (time: number) => {
    clock += Math.min((time - previous) / 1000, 0.05)
    previous = time
    frame(clock)
    id = requestAnimationFrame(loop)
  }
  const sync = () => {
    cancelAnimationFrame(id)
    if (!onScreen || document.visibilityState !== 'visible') return
    if (isStill()) {
      id = requestAnimationFrame(() => frame(clock))
      return
    }
    previous = performance.now()
    id = requestAnimationFrame(loop)
  }

  const visibility = new IntersectionObserver(
    ([entry]) => {
      onScreen = entry.isIntersecting
      sync()
    },
    { rootMargin: '80px' },
  )
  visibility.observe(element)
  const resize = new ResizeObserver(() => isStill() && sync())
  resize.observe(element)
  document.addEventListener('visibilitychange', sync)
  const stopWatching = onStillChange(sync)

  return {
    /** Draw again when motion is off, e.g. after a texture loads. */
    refresh: () => isStill() && sync(),
    dispose() {
      cancelAnimationFrame(id)
      visibility.disconnect()
      resize.disconnect()
      document.removeEventListener('visibilitychange', sync)
      stopWatching()
    },
  }
}

/** Any CSS color, as shaders want it. */
export function toRgb(color: string): [number, number, number] {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  probe.fillStyle = color
  probe.fillRect(0, 0, 1, 1)
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}
