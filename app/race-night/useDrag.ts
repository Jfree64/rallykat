'use client'

import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

/** A finger is never quite still, so less than this is a tap. */
const MOVED_PX = 6
/** How close to the edge of the screen a drag scrolls the page, and how fast at most. */
const EDGE_PX = 56
const SCROLL_PX = 12
/** A drop this close to something still counts, so the gaps in the list aren't dead. */
const NEAR_PX = 36

/** What's being dragged: "rider:3" onto another rider, or "heat:0" onto another heat. */
type Key = string
const kindOf = (key: Key) => key.split(':')[0]

const distance = (x: number, y: number, box: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>) =>
  Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom))

export interface Drag {
  key: Key
  /** What letting go would drop it on. */
  over: Key | null
}

/**
 * Drags anything with a `data-drag` key by its handle, onto anything else of the same kind. Only
 * the handle takes over the touch, so a finger anywhere else still scrolls the list.
 */
export function useDrag(onDrop: (from: Key, to: Key) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const dropped = useRef(false)
  const drop = useRef(onDrop)
  useEffect(() => {
    drop.current = onDrop
  })
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  const onPointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
    const item = event.currentTarget.closest<HTMLElement>('[data-drag]')
    if (!item || event.button !== 0 || !event.isPrimary || stop.current) return
    const key = item.dataset.drag!
    const id = event.pointerId
    const start = { x: event.clientX, y: event.clientY, scroll: window.scrollY }
    const at = { x: start.x, y: start.y }
    const home = item.getBoundingClientRect()
    // With one column there's nowhere to go sideways, so only up and down matter.
    const list = item.closest('ol')?.getBoundingClientRect() ?? home
    const oneColumn = home.width > list.width / 2 + 1
    let moving = false
    let over: Key | null = null
    let frame = 0
    dropped.current = false

    // The bar at the bottom covers part of the list.
    const bottom = () => document.querySelector('[data-drag-edge]')?.getBoundingClientRect().top ?? window.innerHeight

    const find = (): Key | null => {
      if (at.y > bottom()) return null
      const x = oneColumn ? start.x : at.x
      // Its own spot is empty meanwhile. Letting go there puts it back.
      const y = at.y + window.scrollY - start.scroll
      let nearest = distance(x, y, home)
      let found: Key | null = null
      for (const other of document.querySelectorAll<HTMLElement>(`[data-drag^="${kindOf(key)}:"]`)) {
        if (other === item) continue
        const away = distance(x, at.y, other.getBoundingClientRect())
        if (away < nearest && away <= NEAR_PX) {
          nearest = away
          found = other.dataset.drag!
        }
      }
      return found
    }

    // Every frame, not on every move: at the edge the page scrolls under a finger that's still.
    const draw = () => {
      const low = bottom()
      const pull = at.y < EDGE_PX ? at.y - EDGE_PX : at.y > low - EDGE_PX ? at.y - low + EDGE_PX : 0
      if (pull) window.scrollBy({ top: Math.max(-1, Math.min(1, pull / EDGE_PX)) * SCROLL_PX, behavior: 'instant' })
      item.style.transform = `translate(${oneColumn ? 0 : at.x - start.x}px, ${at.y - start.y + window.scrollY - start.scroll}px)`
      const next = find()
      if (next !== over) {
        over = next
        setDrag({ key, over })
      }
      frame = requestAnimationFrame(draw)
    }

    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id) return
      at.x = e.clientX
      at.y = e.clientY
      if (moving || Math.hypot(at.x - start.x, at.y - start.y) < MOVED_PX) return
      moving = true
      setDrag({ key, over })
      navigator.vibrate?.(20)
      draw()
    }
    const finish = (letGo: boolean) => {
      stop.current?.()
      if (!moving) return
      // The browser may still send a click for this, which would pick what was just moved.
      dropped.current = true
      setTimeout(() => (dropped.current = false), 50)
      const target = letGo ? find() : null
      setDrag(null)
      if (target) drop.current(key, target)
    }
    const up = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id) return
      at.x = e.clientX
      at.y = e.clientY
      finish(true)
    }
    const cancel = (e: globalThis.PointerEvent) => e.pointerId === id && finish(false)
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && finish(false)

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', escape)
    stop.current = () => {
      stop.current = null
      cancelAnimationFrame(frame)
      item.style.transform = ''
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', escape)
    }
  }, [])

  /** Goes around the list. */
  const onClickCapture = useCallback((event: MouseEvent) => {
    if (!dropped.current) return
    dropped.current = false
    event.preventDefault()
    event.stopPropagation()
  }, [])

  return { drag, onPointerDown, onClickCapture }
}
