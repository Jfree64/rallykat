'use client'

import { useEffect, useRef, useState } from 'react'
import { describeBuild, type BikeBuild } from '../../lib/bike'
import type { BikeScene } from './BikeScene'
import s from './index.module.css'

type Props = {
  build: BikeBuild
  /** Keeps turning until it's paused, unless the visitor prefers reduced motion. */
  autoSpin?: boolean
  className?: string
}

/** A rider's bike in 3D. Drag to turn it. */
export default function Bike({ build, autoSpin = false, className }: Props) {
  const stageRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<BikeScene | null>(null)
  const buildRef = useRef(build)
  const [spinning, setSpinning] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')

  // three.js is big, so wait until the bike is about to scroll into view.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    let cancelled = false

    async function start() {
      try {
        const { createBikeScene } = await import('./BikeScene')
        if (cancelled || !stage) return
        const scene = createBikeScene(stage)
        sceneRef.current = scene
        await scene.setBuild(buildRef.current)
        if (cancelled) return
        setStatus('ready')
        if (autoSpin && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) setSpinning(true)
      } catch (error) {
        console.error('Error loading the 3D bike:', error)
        if (!cancelled) setStatus('failed')
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        start()
      },
      { rootMargin: '300px' },
    )
    observer.observe(stage)
    return () => {
      cancelled = true
      observer.disconnect()
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [autoSpin])

  useEffect(() => {
    buildRef.current = build
    sceneRef.current?.setBuild(build).then(
      () => setStatus('ready'),
      (error) => {
        console.error('Error loading the 3D bike:', error)
        setStatus('failed')
      },
    )
  }, [build])

  useEffect(() => sceneRef.current?.setSpinning(spinning), [spinning])

  return (
    <div className={[s.viewer, className].filter(Boolean).join(' ')}>
      <div
        ref={stageRef}
        className={status === 'ready' ? `${s.stage} ${s.ready}` : s.stage}
        role="img"
        aria-label={describeBuild(build)}
      />
      {status === 'failed' && <p className={s.message}>Couldn’t load the 3D bike.</p>}
      {status === 'ready' && (
        <button type="button" className={s.spin} onClick={() => setSpinning(!spinning)}>
          {spinning ? 'Pause' : 'Spin'}
        </button>
      )}
    </div>
  )
}
