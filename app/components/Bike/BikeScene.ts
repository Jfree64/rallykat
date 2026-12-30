import {
  Box3,
  CircleGeometry,
  DepthTexture,
  GLSL3,
  Group,
  Mesh,
  NearestFilter,
  NoBlending,
  NormalBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { BIKE_WOOD, logoBackground, type BikeBuild, type BikeType } from '../../lib/bike'

// Draws a model from public/bikes as pixel art: a tiny picture with a few flat shades and an
// outline, scaled up without smoothing. This pulls in three.js, so only import it lazily (see
// ./index.tsx). The bike points along +x with its drive side toward +z. One unit is about 24 mm.

/** Roughly how many art pixels wide the picture is. They're always a whole number of screen pixels. Much lower and logos turn to mush. */
const PIXELS_WIDE = 320
export const REST_ANGLE = -0.45 // Front wheel to the right and a little toward you.
const TILT = 0.3
const SPIN_SPEED = (Math.PI * 2) / 9000 // Radians per ms.
const CAMERA_DISTANCE = 120
const CAMERA_DEPTH = 240

// Materials riders can't change. Match COLORS in scripts/bikes.py.
const PART_COLORS: Record<string, string> = {
  tire: '#3b3d45',
  metal: '#c9ced6',
  spokes: '#b4bac4',
  dark: '#5a5d68',
  basket: '#c39a63',
  weave: '#94693a',
  wood: BIKE_WOOD,
  bottle: '#dfe6ee',
  red: '#ff2d2d',
  plastic: '#eef1f5',
  clear: '#bcd6f2',
}

// See-through materials and how solid they are. Match CLEAR in scripts/bikes.py.
const CLEAR: Record<string, number> = { clear: 0.72 }

// Colors stay in sRGB from start to finish, so a fully lit face is the color the rider picked. The
// shaders multiply them by their alpha, so see-through parts and the floor blend with the page.
function rgb(hex: string): Vector3 {
  const n = parseInt(hex.slice(1), 16)
  return new Vector3((n >> 16) & 255, (n >> 8) & 255, n & 255).divideScalar(255)
}

const PART_VERTEX = /* glsl */ `
  out vec3 vNormal;
  out vec3 vOwnNormal;
  out vec3 vSpot;
  out vec2 vUv;
  void main() {
    vUv = uv;
    vSpot = position;
    vOwnNormal = normal;
    vNormal = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// `solid` ends up in the alpha of the normals. 1 gets an outline. Spokes use 0.6 to go without,
// because they're so close together that outlines would black out the ones behind.
const PART_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform float solid;
  uniform float glowing;
  uniform vec3 glowColor;
  uniform vec3 glowPath[3];
  in vec3 vNormal;
  in vec3 vOwnNormal;
  in vec3 vSpot;
  #ifdef CLEAR
    uniform float opacity;
  #endif
  #ifdef LOGO
    uniform sampler2D logo;
    uniform vec2 logoSize;
    in vec2 vUv;
  #endif
  layout(location = 0) out vec4 outColor;
  layout(location = 1) out vec4 outNormal;

  vec3 nearest(vec3 a, vec3 b) {
    return a + (b - a) * clamp(dot(vSpot - a, b - a) / dot(b - a, b - a), 0.0, 1.0);
  }

  void main() {
    vec3 normal = normalize(vNormal);
    float light = dot(normal, normalize(vec3(-0.45, 0.8, 0.75)));

    vec3 paint = color;
    #ifdef LOGO
      vec2 spot = (vUv - vec2(0.0, 0.5)) / logoSize + 0.5;
      vec4 ink = texture(logo, spot);
      if (ink.a < 0.1 || spot != clamp(spot, 0.0, 1.0)) discard;
      paint = ink.rgb + color * (1.0 - ink.a);
    #endif

    // Black parts still have to show up on a black page.
    vec3 base = 0.1 + 0.9 * paint;
    // Three flat shades and a glint. Shadows lean blue.
    vec3 shade = base * vec3(0.42, 0.4, 0.56);
    if (light > -0.05) shade = base * vec3(0.7, 0.69, 0.78);
    if (light > 0.45) shade = base;
    if (light > 0.93) shade = mix(base, vec3(1.0), 0.45);
    #ifdef CLEAR
      shade = base;
    #endif

    // Whatever faces the underglow from close by picks up its color.
    vec3 stay = nearest(glowPath[0], glowPath[1]) - vSpot;
    vec3 tube = nearest(glowPath[1], glowPath[2]) - vSpot;
    vec3 toGlow = length(stay) < length(tube) ? stay : tube;
    float facing = max(dot(normalize(vOwnNormal), normalize(toGlow)), 0.0);
    float lit = glowing * facing * max(1.0 - length(toGlow) / 13.0, 0.0);
    if (lit > 0.12) shade = mix(shade, (0.25 + 0.75 * base) * glowColor, lit > 0.4 ? 0.75 : 0.4);

    #ifdef CLEAR
      // Tints what's behind it, with streaks of glare that sweep across as the bike turns.
      float streak = mod(vSpot.x + vSpot.y + normal.x * 16.0, 20.0);
      bool glare = streak < 3.2 || (streak > 4.8 && streak < 6.0);
      outColor = vec4(glare ? mix(shade, vec3(1.0), 0.4) : shade, 1.0) * opacity;
    #else
      outColor = vec4(shade, 1.0);
    #endif
    outNormal = vec4(normal * 0.5 + 0.5, solid);
  }
`

// The light strips themselves. The alpha marks them for the halo in SCREEN_FRAGMENT.
const GLOW_FRAGMENT = /* glsl */ `
  uniform vec3 glowColor;
  layout(location = 0) out vec4 outColor;
  layout(location = 1) out vec4 outNormal;
  void main() {
    outColor = vec4(mix(glowColor, vec3(1.0), 0.6), 1.0);
    outNormal = vec4(0.5, 0.5, 0.5, 0.75);
  }
`

const FLOOR_VERTEX = /* glsl */ `
  out vec2 vSpot;
  void main() {
    vSpot = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// A checkered turntable with a shadow under the bike.
const FLOOR_FRAGMENT = /* glsl */ `
  uniform float radius;
  uniform float reach;
  uniform float glowing;
  uniform vec3 glowColor;
  uniform vec2 glowReach;
  in vec2 vSpot;
  layout(location = 0) out vec4 outColor;
  layout(location = 1) out vec4 outNormal;
  void main() {
    if (length(vSpot) > radius) discard;
    vec2 tile = floor(vSpot / 6.0);
    float check = mod(tile.x + tile.y, 2.0);
    bool shadow = length(vec2(max(abs(vSpot.x) - reach, 0.0), vSpot.y)) < 4.0;
    bool rim = length(vSpot) > radius - 1.2;
    outColor = shadow ? vec4(0.0, 0.0, 0.0, 0.6) : vec4(vec3(1.0), rim ? 0.3 : mix(0.05, 0.14, check));
    outNormal = vec4(0.0);

    // A pool of light in a few steps, dithered where they meet.
    float away = length(vec2(vSpot.x - clamp(vSpot.x, glowReach.x, glowReach.y), vSpot.y));
    ivec2 cell = ivec2(gl_FragCoord.xy) % 2;
    float dither = float[4](0.0, 0.5, 0.75, 0.25)[cell.x + cell.y * 2];
    float pool = glowing * floor(max(1.0 - away / 15.0, 0.0) * 4.0 + dither) / 4.0 * 0.7;
    float alpha = pool + outColor.a * (1.0 - pool);
    outColor = vec4(glowColor * pool + outColor.rgb * outColor.a * (1.0 - pool), alpha);
  }
`

const SCREEN_VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

// Outlines whatever has something nearer right next to it, so thin parts keep their full width.
const SCREEN_FRAGMENT = /* glsl */ `
  uniform sampler2D colors;
  uniform sampler2D normals;
  uniform sampler2D depths;
  uniform vec2 size;
  uniform float glowing;
  uniform vec3 glowColor;
  layout(location = 0) out vec4 outColor;
  void main() {
    ivec2 here = ivec2(gl_FragCoord.xy);
    vec4 color = texelFetch(colors, here, 0);
    vec4 normal = texelFetch(normals, here, 0);
    float depth = normal.a > 0.5 ? texelFetch(depths, here, 0).r * ${CAMERA_DEPTH.toFixed(1)} : 1e6;

    bool isGlow = abs(normal.a - 0.75) < 0.1;
    bool outline = false;
    bool crease = false;
    for (int i = 0; i < 4 && !isGlow; i++) {
      ivec2 there = here + ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1))[i];
      if (any(lessThan(there, ivec2(0))) || any(greaterThanEqual(there, ivec2(size)))) continue;
      vec4 nextNormal = texelFetch(normals, there, 0);
      if (nextNormal.a < 0.9) continue;
      float nearer = depth - texelFetch(depths, there, 0).r * ${CAMERA_DEPTH.toFixed(1)};
      if (nearer > 1.6) outline = true;
      else if (nearer > 0.0 && dot(normal.xyz * 2.0 - 1.0, nextNormal.xyz * 2.0 - 1.0) < 0.3) crease = true;
    }
    if (outline) color = vec4(normal.a > 0.5 ? color.rgb * 0.22 : vec3(0.02, 0.02, 0.035), 1.0);
    else if (crease) color.rgb *= 0.72;
    outColor = color;

    // A halo around the light strips.
    if (glowing > 0.0 && !isGlow) {
      float halo = 0.0;
      for (int x = -6; x <= 6; x++) {
        for (int y = -6; y <= 6; y++) {
          ivec2 there = here + ivec2(x, y);
          if (any(lessThan(there, ivec2(0))) || any(greaterThanEqual(there, ivec2(size)))) continue;
          if (abs(texelFetch(normals, there, 0).a - 0.75) < 0.1) halo = max(halo, 1.0 - length(vec2(x, y)) / 7.0);
        }
      }
      halo = ceil(halo * 4.0) / 4.0 * 0.55;
      outColor = vec4(outColor.rgb + glowColor * halo * (1.0 - outColor.rgb * 0.6), max(outColor.a, halo));
    }
  }
`

// Shared by every shader of one model, so the underglow is set in one place.
type Glow = {
  glowing: { value: number }
  glowColor: { value: Vector3 }
  glowPath: { value: Vector3[] }
  glowReach: { value: Vector2 }
}

type Model = {
  root: Group
  /** By material name. */
  paint: Record<string, ShaderMaterial>
  glow: Glow
  /** How many times longer than tall the space for the logo is. */
  logoSpace: number
  radius: number
  /** How far up the picture the bike reaches at any angle, from the middle of the floor. */
  top: number
}

export type BikeScene = {
  setBuild: (build: BikeBuild) => Promise<void>
  setSpinning: (spinning: boolean) => void
  /** Draws the bike at an angle right away. Copy the canvas before doing anything else, or it's empty. */
  shoot: (angle: number) => HTMLCanvasElement
  /** How far down the picture the middle of the floor is, from 0 to 1. */
  floorLine: () => number
  dispose: () => void
}

/**
 * Fills a container on the page, or takes a size in art pixels to only be drawn with `shoot`.
 * Throws if WebGL isn't available.
 */
export function createBikeScene(place: HTMLElement | { width: number; height: number }): BikeScene {
  const container = place instanceof HTMLElement ? place : null
  const renderer = new WebGLRenderer({ alpha: true })
  const canvas = renderer.domElement
  container?.append(canvas)

  const scene = new Scene()
  const camera = new OrthographicCamera()
  camera.near = CAMERA_DISTANCE - CAMERA_DEPTH / 2
  camera.far = CAMERA_DISTANCE + CAMERA_DEPTH / 2
  camera.position.set(0, Math.sin(TILT) * CAMERA_DISTANCE, Math.cos(TILT) * CAMERA_DISTANCE)
  camera.lookAt(0, 0, 0)

  // Colors, plus the normals and depth that the outlines come from.
  const target = new WebGLRenderTarget(1, 1, {
    count: 2,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthTexture: new DepthTexture(1, 1),
  })
  const screenSize = new Vector2(1, 1)
  const screen = new Scene()
  const screenMesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms: {
        colors: { value: target.textures[0] },
        normals: { value: target.textures[1] },
        depths: { value: target.depthTexture },
        size: { value: screenSize },
        glowing: { value: 0 },
        glowColor: { value: new Vector3() },
      },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: SCREEN_FRAGMENT,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    }),
  )
  screenMesh.frustumCulled = false
  screen.add(screenMesh)

  const loader = new GLTFLoader()
  const models = new Map<BikeType, Promise<Model>>()
  const logos = new TextureLoader()
  let logo: Texture | null = null
  let current: Model | null = null
  let latest: BikeBuild | null = null
  let disposed = false

  // Frames are only drawn while something moves and the bike is on screen.
  let angle = REST_ANGLE
  let velocity = 0 // Radians per ms.
  let spinning = false
  let visible = container !== null
  let dragX: number | null = null
  let frame = 0
  let lastTime = 0

  function requestFrame() {
    if (!frame && !disposed && visible) frame = requestAnimationFrame(draw)
  }

  function render() {
    if (current) current.root.rotation.y = angle
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(screen, camera)
  }

  function draw(now: number) {
    frame = 0
    const elapsed = lastTime ? Math.min(now - lastTime, 50) : 16
    const cruise = spinning ? SPIN_SPEED : 0
    if (dragX === null) {
      // Flicks and starts ease into the normal speed.
      velocity = cruise + (velocity - cruise) * Math.exp(-elapsed / 350)
      if (Math.abs(velocity - cruise) < 0.00002) velocity = cruise
      angle += velocity * elapsed
    }
    render()
    const moving = dragX === null && velocity !== 0
    lastTime = moving ? now : 0
    if (moving) requestFrame()
  }

  /** How many art pixels to draw. */
  function measure(): { width: number; height: number } | null {
    if (!(place instanceof HTMLElement)) return place
    const { clientWidth, clientHeight } = place
    if (!clientWidth || !clientHeight) return null
    const ratio = window.devicePixelRatio || 1
    const pixel = Math.max(1, Math.round((clientWidth * ratio) / PIXELS_WIDE))
    // Round up and let the container crop the rest, so every art pixel is the same size.
    const width = Math.ceil((clientWidth * ratio) / pixel)
    const height = Math.ceil((clientHeight * ratio) / pixel)
    canvas.style.width = `${(width * pixel) / ratio}px`
    canvas.style.height = `${(height * pixel) / ratio}px`
    return { width, height }
  }

  function fit() {
    const size = measure()
    if (!size) return
    const { width, height } = size
    renderer.setSize(width, height, false)
    target.setSize(width, height)
    screenSize.set(width, height)
    if (current) {
      // Room for the turntable and for the bike at any angle, so nothing gets cut off mid-spin.
      const { radius, top } = current
      const bottom = -radius * Math.sin(TILT)
      const scale = Math.max((2 * radius) / width, (top - bottom) / height) * 1.05
      const middle = (top + bottom) / 2
      camera.left = (-width * scale) / 2
      camera.right = (width * scale) / 2
      camera.top = middle + (height * scale) / 2
      camera.bottom = middle - (height * scale) / 2
      camera.updateProjectionMatrix()
    }
    requestFrame()
  }

  async function load(type: BikeType): Promise<Model> {
    const { scene: bike } = await loader.loadAsync(`/bikes/${type}.glb`)
    const paint: Model['paint'] = {}
    const glowPath = [0, 1, 2].map((i) => bike.getObjectByName(`glow_${i}`)!.position)
    const glow: Glow = {
      glowing: { value: 0 },
      glowColor: { value: new Vector3() },
      glowPath: { value: glowPath },
      glowReach: { value: new Vector2() },
    }
    let logoSpace = 1
    bike.traverse((node) => {
      if (!(node instanceof Mesh)) return
      const { name } = node.material
      const clear = name in CLEAR
      if (name === 'logo') logoSpace = 2 * Math.max(...node.geometry.getAttribute('uv').array)
      node.material = paint[name] ??= new ShaderMaterial({
        glslVersion: GLSL3,
        uniforms: {
          color: { value: rgb(PART_COLORS[name] ?? '#ffffff') },
          solid: { value: name === 'spokes' ? 0.6 : 1 },
          ...(name === 'logo' && { logo: { value: null }, logoSize: { value: new Vector2(1, 1) } }),
          ...(clear && { opacity: { value: CLEAR[name] } }),
          ...glow,
        },
        defines: name === 'logo' ? { LOGO: '' } : clear ? { CLEAR: '' } : {},
        vertexShader: PART_VERTEX,
        fragmentShader: name === 'glow' ? GLOW_FRAGMENT : PART_FRAGMENT,
        // Clear parts go on last, over the colors behind them. Their normals and depth replace what's
        // there, so they get the outlines instead.
        transparent: clear,
        premultipliedAlpha: clear,
        blending: clear ? NormalBlending : NoBlending,
      })
    })
    const box = new Box3().setFromObject(bike)
    const size = box.getSize(new Vector3())
    bike.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, 0)
    // Only the part of the downtube within 20 units of the floor lights it.
    const [stay, bottom, tube] = glowPath
    const lit = tube.y > 20 ? (20 - bottom.y) / (tube.y - bottom.y) : 1
    glow.glowReach.value.set(stay.x, bottom.x + (tube.x - bottom.x) * lit).addScalar(bike.position.x)
    const radius = size.x / 2 + 3
    const floor = new Mesh(
      new CircleGeometry(radius + 4, 48),
      new ShaderMaterial({
        glslVersion: GLSL3,
        uniforms: { radius: { value: radius }, reach: { value: size.x / 2 - 14 }, ...glow },
        vertexShader: FLOOR_VERTEX,
        fragmentShader: FLOOR_FRAGMENT,
        // The see-through floor is blended with the page at the end, not here.
        blending: NoBlending,
        depthWrite: false,
      }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.renderOrder = -1
    const root = new Group()
    root.add(floor, bike)
    root.updateMatrixWorld(true)
    let top = radius * Math.sin(TILT)
    const point = new Vector3()
    bike.traverse((node) => {
      if (!(node instanceof Mesh)) return
      const spots = node.geometry.getAttribute('position')
      for (let i = 0; i < spots.count; i++) {
        point.fromBufferAttribute(spots, i).applyMatrix4(node.matrixWorld)
        // Things look higher up when they're turned to the back.
        top = Math.max(top, point.y * Math.cos(TILT) + Math.hypot(point.x, point.z) * Math.sin(TILT))
      }
    })
    return { root, paint, glow, logoSpace, radius, top }
  }

  function loadOnce(type: BikeType) {
    let model = models.get(type)
    if (!model) {
      model = load(type)
      // A failed download can be tried again.
      model.catch(() => models.delete(type))
      models.set(type, model)
    }
    return model
  }

  /** Null if there isn't one or it's broken. The bike still works without it. */
  async function loadLogo(src: string | null): Promise<Texture | null> {
    if (!src || logo?.name === src) return src ? logo : null
    const texture = await logos.loadAsync(src).catch(() => null)
    if (!texture) return null
    texture.name = src
    // Row 0 is the top in the models too.
    texture.flipY = false
    // Keeps see-through edges from picking up black.
    texture.premultiplyAlpha = true
    return texture
  }

  async function setBuild(build: BikeBuild) {
    latest = build
    const [model, nextLogo] = await Promise.all([loadOnce(build.type), loadLogo(build.logo)])
    // Something else was picked while this one downloaded.
    if (disposed || latest !== build) return
    if (nextLogo !== logo) logo?.dispose()
    logo = nextLogo
    const shown = new Set([`bars_${build.bars}`, `wheels_${build.wheels}`])
    model.root.traverse((node) => {
      if (node.name === 'glow') node.visible = build.glow
      else if (node.name === 'logo') node.visible = logo !== null
      else if (/^(bars|wheels)_/.test(node.name) && node.parent && !/^(bars|wheels)_/.test(node.parent.name)) {
        node.visible = shown.has(node.name)
      }
    })
    for (const [name, hex] of Object.entries(build.colors)) {
      if (model.paint[name]) model.paint[name].uniforms.color.value = rgb(hex)
    }
    if (logo) {
      const { color, logo: map, logoSize } = model.paint.logo.uniforms
      color.value = rgb(logoBackground(build))
      map.value = logo
      // As big as fits.
      const { width, height: tall } = logo.image as HTMLImageElement
      const shape = width / tall
      const height = Math.min(1, model.logoSpace / shape)
      logoSize.value.set(shape * height, height)
    }
    const glowColor = rgb(build.colors.glow)
    for (const uniforms of [model.glow, screenMesh.material.uniforms]) {
      uniforms.glowing.value = build.glow ? 1 : 0
      uniforms.glowColor.value = glowColor
    }
    if (model !== current) {
      if (current) scene.remove(current.root)
      current = model
      scene.add(model.root)
      fit()
    }
    requestFrame()
  }

  function shoot(next: number) {
    angle = next
    render()
    return canvas
  }

  function setSpinning(next: boolean) {
    spinning = next
    requestFrame()
  }

  let lastMove = 0
  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || !e.isPrimary) return
    canvas.setPointerCapture(e.pointerId)
    dragX = e.clientX
    lastMove = e.timeStamp
    velocity = 0
  }
  function onPointerMove(e: PointerEvent) {
    if (dragX === null || !e.isPrimary) return
    const delta = ((e.clientX - dragX) / Math.max(container?.clientWidth ?? 0, 1)) * Math.PI * 1.5
    velocity = delta / Math.max(e.timeStamp - lastMove, 8)
    angle += delta
    dragX = e.clientX
    lastMove = e.timeStamp
    requestFrame()
  }
  function onPointerEnd(e: PointerEvent) {
    if (dragX === null || !e.isPrimary) return
    dragX = null
    // Held still before letting go, so it wasn't a flick.
    if (e.timeStamp - lastMove > 80 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) velocity = 0
    requestFrame()
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerEnd)
  canvas.addEventListener('pointercancel', onPointerEnd)

  const resize = new ResizeObserver(fit)
  if (container) resize.observe(container)
  const onScreen = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting
    lastTime = 0
    requestFrame()
  })
  if (container) onScreen.observe(container)

  return {
    setBuild,
    setSpinning,
    shoot,
    // The camera looks straight at it.
    floorLine: () => camera.top / (camera.top - camera.bottom),
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      resize.disconnect()
      onScreen.disconnect()
      // Browsers only allow a handful of WebGL contexts, so hand this one back now.
      target.dispose()
      logo?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
