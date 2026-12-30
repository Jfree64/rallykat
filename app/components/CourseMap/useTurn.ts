import { useEffect } from 'react'
import type { Map as MapboxMap } from 'mapbox-gl'
import { useStill } from '../acid/motion'

/** Turns the map, except while someone is dragging it or motion is off. */
export function useTurn(map: MapboxMap | null, degreesPerMs: number, paused = false) {
  const still = useStill()

  useEffect(() => {
    if (!map || paused || still) return
    const canvas = map.getCanvasContainer()
    let held = false
    let last = performance.now()
    let frame = requestAnimationFrame(function turn(now) {
      // Capped so the map doesn't jump after the tab was in the background.
      const elapsed = Math.min(Math.max(now - last, 0), 100)
      if (!held) map.setBearing(map.getBearing() + elapsed * degreesPerMs)
      last = now
      frame = requestAnimationFrame(turn)
    })
    // Not on a map that can't be dragged: a tap or a scroll past it shouldn't stop it.
    const hold = () => { held = map.dragPan.isEnabled() }
    const letGo = () => { held = false }
    canvas.addEventListener('pointerdown', hold)
    window.addEventListener('pointerup', letGo)
    window.addEventListener('pointercancel', letGo)
    return () => {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('pointerdown', hold)
      window.removeEventListener('pointerup', letGo)
      window.removeEventListener('pointercancel', letGo)
    }
  }, [map, degreesPerMs, paused, still])
}
