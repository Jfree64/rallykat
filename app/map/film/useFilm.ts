import { useCallback, useEffect, useRef, type RefObject } from 'react'
import type { Map as MapboxMap } from 'mapbox-gl'
import { useStill } from '../../components/acid/motion'
import { showCourse } from '../../components/CourseMap/course'
import { projectOnto } from '../recordVideo'
import type { Film } from '.'

/**
 * Plays a film over the map, again and again. It holds one frame when motion is off. Returns a function
 * that goes to a time in it.
 */
export function useFilm(
  map: MapboxMap | null,
  film: Film | null,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  paused: boolean,
) {
  const still = useStill()
  const time = useRef<number | null>(null)
  const drawRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    // The film may have left it hidden.
    if (map && !film) showCourse(map, true)
    const ctx = canvasRef.current?.getContext('2d')
    if (!film || !ctx || paused) return
    time.current ??= still ? film.statsAt : 0

    const draw = () => {
      // The name and stats can play before the map has loaded.
      const now = map ? time.current! % film.seconds : Math.min(time.current!, film.statsAt)
      time.current = now
      const { bearing, visible, hasCourse } = film.camera(now)
      if (map) showCourse(map, hasCourse)
      if (visible) map?.setBearing(bearing)
      film.draw(ctx, now, (points) => {
        if (!map) return null
        map.setBearing(bearing)
        return projectOnto(map, points, ctx.canvas.width)
      })
    }
    drawRef.current = draw
    draw()
    if (still) return

    let last = performance.now()
    let frame = requestAnimationFrame(function play(now) {
      // Capped so it doesn't jump after the tab was in the background.
      time.current! += Math.min(Math.max(now - last, 0), 100) / 1000
      last = now
      draw()
      frame = requestAnimationFrame(play)
    })
    return () => cancelAnimationFrame(frame)
  }, [map, film, canvasRef, paused, still])

  /** Goes there, unless `unless` is true of where it is now. */
  return useCallback((to: number, unless?: (now: number) => boolean) => {
    if (time.current !== null && unless?.(time.current)) return
    time.current = to
    drawRef.current?.()
  }, [])
}
