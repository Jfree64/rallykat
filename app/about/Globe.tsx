'use client'

import { useEffect, useRef } from 'react'
import type { City } from './cities'
import { drawGlobe, type Inks, type View } from './drawGlobe'

/** Over the Atlantic, where every city shows. */
const START: View = { lon: -52, lat: 26 }
const TURN = 6 // Degrees a second, the way the real one goes.
const MAX_TILT = 70
/** The globe's share of the canvas. The rest is room for the sights to run past it. */
const FILL = 0.92

type Props = {
  cities: City[]
  /** The city to turn to, or null to keep turning. */
  active: number | null
  className?: string
}

/** The shortest way round from one longitude to another. */
const turnBetween = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180

/** A wireframe globe. Drag it to spin it. */
export default function Globe({ cities, active, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const activeRef = useRef(active)
  const wakeRef = useRef<() => void>(() => {})

  useEffect(() => {
    activeRef.current = active
    wakeRef.current()
  }, [active])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const styles = getComputedStyle(canvas)
    const inks: Inks = {
      line: styles.getPropertyValue('--ink').trim(),
      paper: styles.getPropertyValue('--paper').trim(),
      font: styles.fontFamily,
    }
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')

    const view: View = { ...START }
    const size = { width: 0, height: 0 }
    let speed = -TURN
    let grab: { id: number; x: number; y: number; at: number } | null = null
    let onScreen = false
    let frame = 0
    let last = 0

    const radius = () => (Math.min(size.width, size.height) / 2) * FILL

    const draw = () => {
      if (size.width) drawGlobe(ctx, size, radius(), view, inks, cities, activeRef.current)
    }

    /** Moves the globe along. Returns false once there's nothing left to do. */
    const step = (seconds: number): boolean => {
      if (grab) return false
      const city = activeRef.current === null ? null : cities[activeRef.current]
      if (city) {
        speed = -TURN
        const turn = turnBetween(view.lon, city.lon)
        const tilt = city.lat * 0.75 - view.lat
        const share = calm.matches ? 1 : 1 - Math.exp(-seconds * 7)
        view.lon += turn * share
        view.lat += tilt * share
        return Math.abs(turn) + Math.abs(tilt) > 0.05 && !calm.matches
      }
      if (calm.matches) return false
      // A flick runs down to the usual pace.
      speed += (-TURN - speed) * (1 - Math.exp(-seconds * 1.6))
      view.lon += speed * seconds
      view.lat += (START.lat - view.lat) * (1 - Math.exp(-seconds * 0.8))
      return true
    }

    const tick = (now: number) => {
      const more = step(Math.min((now - last) / 1000, 0.1))
      last = now
      draw()
      frame = more && onScreen ? requestAnimationFrame(tick) : 0
    }

    const wake = () => {
      if (frame || !onScreen) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
    wakeRef.current = wake

    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const density = Math.min(window.devicePixelRatio || 1, 2)
      size.width = width
      size.height = height
      canvas.width = Math.round(width * density)
      canvas.height = Math.round(height * density)
      ctx.setTransform(density, 0, 0, density, 0, 0)
      draw()
    })
    resize.observe(canvas)

    const watch = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      if (onScreen) wake()
      else {
        cancelAnimationFrame(frame)
        frame = 0
      }
    })
    watch.observe(canvas)

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      grab = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp }
      speed = 0
      canvas.setPointerCapture(event.pointerId)
      canvas.dataset.grabbed = ''
    }
    const onMove = (event: PointerEvent) => {
      if (grab?.id !== event.pointerId) return
      // One radius of travel is one radian, so the surface keeps up with the pointer.
      const degrees = 57.3 / radius()
      const turn = -(event.clientX - grab.x) * degrees
      const seconds = Math.max((event.timeStamp - grab.at) / 1000, 0.001)
      view.lon += turn
      view.lat = Math.max(-MAX_TILT, Math.min(MAX_TILT, view.lat + (event.clientY - grab.y) * degrees))
      speed = Math.max(-220, Math.min(220, speed * 0.6 + (turn / seconds) * 0.4))
      grab = { id: grab.id, x: event.clientX, y: event.clientY, at: event.timeStamp }
      draw()
    }
    const onUp = (event: PointerEvent) => {
      if (grab?.id !== event.pointerId) return
      // Held still before letting go.
      if (event.timeStamp - grab.at > 80) speed = 0
      grab = null
      delete canvas.dataset.grabbed
      wake()
    }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    calm.addEventListener('change', wake)
    // The names are drawn with the page's own font.
    document.fonts.ready.then(draw)

    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      watch.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      calm.removeEventListener('change', wake)
      wakeRef.current = () => {}
    }
  }, [cities])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label={`A globe with ${new Intl.ListFormat('en').format(cities.map((city) => city.name))} marked on it`}
    />
  )
}
