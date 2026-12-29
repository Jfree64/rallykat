'use client'

import { useEffect, useRef } from 'react'
import type { Map as MapboxMap, MapMouseEvent } from 'mapbox-gl'
import { calculateDistanceFeet, type TrackPoint } from '../utils/gpxParser'
import s from './page.module.css'

// Feet per mark. Every tenth mark has a number.
const STEPS = [0.1, 0.5, 1, 5, 10, 50, 100, 500, 1000, 5000, 10_000, 50_000, 100_000, 500_000, 1_000_000]
const MIN_GAP = 7

/** Feet covered by one pixel at the middle of a flat map. */
function feetPerPixel(map: MapboxMap): number {
  const { clientWidth, clientHeight } = map.getContainer()
  const [a, b] = [-50, 50].map((dx) => map.unproject([clientWidth / 2 + dx, clientHeight / 2]))
  return calculateDistanceFeet([{ lat: a.lat, lon: a.lng }, { lat: b.lat, lon: b.lng }]) / 100
}

function drawMarks(canvas: HTMLCanvasElement, zero: number, scale: number, vertical: boolean) {
  const ratio = window.devicePixelRatio || 1
  const { clientWidth: width, clientHeight: height } = canvas
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  const ctx = canvas.getContext('2d')
  if (!ctx || !(scale > 0)) return
  const { color, fontFamily } = getComputedStyle(canvas)
  const [length, depth] = vertical ? [height, width] : [width, height]
  const step = STEPS.find((feet) => feet / scale >= MIN_GAP) ?? STEPS[STEPS.length - 1]
  const gap = step / scale

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = color
  ctx.font = `600 11px ${fontFamily}`
  ctx.fontStretch = 'extra-condensed'
  ctx.textBaseline = 'top'
  if (vertical) {
    // Reads from bottom to top, like the scale on a survey.
    ctx.translate(0, height)
    ctx.rotate(-Math.PI / 2)
  }

  const first = Math.ceil((vertical ? zero - length : -zero) / gap)
  const last = Math.floor((vertical ? zero : length - zero) / gap)
  for (let i = first; i <= last; i++) {
    const at = vertical ? length - zero + i * gap : zero + i * gap
    const major = i % 10 === 0
    const tall = major ? depth : i % 5 === 0 ? depth * 0.45 : depth * 0.28
    ctx.fillRect(Math.round(at), depth - tall, major ? 2 : 1, tall)
    if (major) ctx.fillText(Math.abs(i * step).toLocaleString(), Math.round(at) + 5, 3)
  }
}

type Props = {
  map: MapboxMap | null
  /** Where the rulers read zero. */
  origin: TrackPoint | null
}

/** Rulers along the top and left of a flat map, in feet from the course's first point. */
export default function Ruler({ map, origin }: Props) {
  const acrossRef = useRef<HTMLCanvasElement>(null)
  const downRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const [across, down, box] = [acrossRef.current, downRef.current, boxRef.current]
    if (!map || !across || !down || !box) return
    const zero = origin ?? { lat: map.getCenter().lat, lon: map.getCenter().lng }

    const draw = () => {
      const scale = feetPerPixel(map)
      const { x, y } = map.project([zero.lon, zero.lat])
      drawMarks(across, x - across.offsetLeft, scale, false)
      drawMarks(down, y - down.offsetTop, scale, true)
    }
    const follow = ({ point }: MapMouseEvent) => {
      box.style.setProperty('--x', `${point.x}px`)
      box.style.setProperty('--y', `${point.y}px`)
      box.dataset.tracking = 'true'
    }
    const leave = () => { delete box.dataset.tracking }

    draw()
    document.fonts.ready.then(draw)
    map.on('move', draw)
    map.on('resize', draw)
    map.on('mousemove', follow)
    map.on('mouseout', leave)
    return () => {
      map.off('move', draw)
      map.off('resize', draw)
      map.off('mousemove', follow)
      map.off('mouseout', leave)
    }
  }, [map, origin])

  return (
    <div ref={boxRef} className={s.rulers} aria-hidden="true">
      <canvas ref={acrossRef} className={s.across} />
      <canvas ref={downRef} className={s.down} />
      <span className={s.rulerUnit}>ft</span>
    </div>
  )
}
