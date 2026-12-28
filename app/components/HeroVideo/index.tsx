'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { ScreenEffect, SiteSettings } from '../../lib/sanity'
import s from './index.module.css'

interface Props {
  video?: SiteSettings['heroVideo']
  poster?: SiteSettings['heroPoster']
  effect?: ScreenEffect | null
  /** 0–100, default 60 */
  intensity?: number | null
  /** 0–90, default 40 */
  dim?: number | null
}

const EFFECTS: ScreenEffect[] = ['crt', 'vhs', 'lcd', 'none']

const EFFECT_CLASS: Record<ScreenEffect, string> = {
  crt: s.crt,
  vhs: s.vhs,
  lcd: s.lcd,
  none: s.none,
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

// Matches the Studio's hard limit; anything bigger stays on the poster.
const MAX_VIDEO_BYTES = 8e6

type NetworkInformation = { saveData?: boolean; effectiveType?: string }

const clamp = (value: number | null | undefined, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback

// Deliberately low-res (~20–40 KB): the screen effect hides the detail and it's the LCP image.
// fit=max so narrower uploads are never upscaled.
const posterSrc = (url: string) =>
  `${url}${url.includes('?') ? '&' : '?'}w=640&fit=max&q=50&auto=format`

// Stay on the poster for oversized files, data savers, very slow connections and unplayable formats.
function canLoadVideo(mimeType: string | null, size: number | null) {
  if (size && size > MAX_VIDEO_BYTES) return false
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection
  if (connection?.saveData) return false
  if (connection?.effectiveType === 'slow-2g' || connection?.effectiveType === '2g') return false
  if (mimeType && document.createElement('video').canPlayType(mimeType) === '') return false
  return true
}

/** Fixed, full-viewport background: poster first, then a muted looping video under a CSS screen effect. */
export default function HeroVideo({ video, poster, effect, intensity, dim }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  // Assume reduced motion until the media query has been read; the server can't know.
  const [reducedMotion, setReducedMotion] = useState(true)
  const [mounted, setMounted] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  // Scrolled well past the hero, where the list panel covers the video: pause to save battery.
  const [offscreen, setOffscreen] = useState(false)

  const src = video?.url || null
  const mimeType = video?.mimeType || null
  const size = video?.size ?? null
  const posterUrl = poster?.url ? posterSrc(poster.url) : undefined
  const screen: ScreenEffect = effect && EFFECTS.includes(effect) ? effect : 'crt'
  const fx = clamp(intensity, 0, 100, 60) / 100
  const shade = clamp(dim, 0, 90, 40) / 100

  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION)
    const update = () => setReducedMotion(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  // Mount the <video> only after the page has loaded and the main thread is idle, so it
  // never competes with the poster, fonts or hydration.
  useEffect(() => {
    if (!src || mounted || failed || reducedMotion || !canLoadVideo(mimeType, size)) return

    let idleId: number | null = null
    let timeoutId: number | null = null

    const cancel = () => {
      if (idleId !== null) window.cancelIdleCallback(idleId)
      if (timeoutId !== null) window.clearTimeout(timeoutId)
      idleId = null
      timeoutId = null
    }
    const mountIfVisible = () => {
      if (document.visibilityState === 'visible') setMounted(true)
    }
    const schedule = () => {
      cancel()
      if (document.visibilityState !== 'visible') return
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(mountIfVisible, { timeout: 3000 })
      } else {
        timeoutId = window.setTimeout(mountIfVisible, 1000)
      }
    }
    // A tab opened in the background waits until it's actually viewed.
    const onVisibilityChange = () => {
      if (document.readyState === 'complete') schedule()
    }

    if (document.readyState === 'complete') schedule()
    else window.addEventListener('load', schedule, { once: true })
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      cancel()
      window.removeEventListener('load', schedule)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [src, mimeType, size, mounted, failed, reducedMotion])

  useEffect(() => {
    if (!mounted) return
    let frame = 0
    const update = () => {
      frame = 0
      setOffscreen(window.scrollY > window.innerHeight * 1.5)
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [mounted])

  // Play only while the tab is visible, the hero is near the viewport and motion is allowed.
  useEffect(() => {
    const el = videoRef.current
    if (!mounted || failed || !el) return

    const sync = () => {
      if (document.visibilityState === 'visible' && !reducedMotion && !offscreen) {
        el.play().catch((error: unknown) => {
          // Autoplay refused (e.g. iOS Low Power Mode): drop the video so it stops
          // downloading and stay on the poster. AbortErrors from pause() are expected.
          if (error instanceof DOMException && error.name === 'NotAllowedError') setFailed(true)
        })
      } else {
        el.pause()
      }
    }

    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [mounted, failed, reducedMotion, offscreen])

  const onError = () => {
    setFailed(true)
    setPlaying(false)
  }

  return (
    <div
      className={`${s.root} ${EFFECT_CLASS[screen]}`}
      style={{ '--fx': fx, '--dim': shade } as CSSProperties}
      aria-hidden="true"
    >
      {poster?.lqip && <div className={s.lqip} style={{ backgroundImage: `url("${poster.lqip}")` }} />}
      {posterUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- Sanity's CDN already sizes and encodes it
        <img className={s.poster} src={posterUrl} alt="" fetchPriority="high" />
      ) : (
        <div className={s.fallback} />
      )}
      {src && mounted && !failed && (
        <video
          ref={videoRef}
          className={s.video}
          data-visible={(playing && !reducedMotion) || undefined}
          poster={posterUrl}
          muted
          playsInline
          loop
          autoPlay
          preload="auto"
          disablePictureInPicture
          disableRemotePlayback
          tabIndex={-1}
          aria-hidden="true"
          onPlaying={() => setPlaying(true)}
          onError={onError}
        >
          <source src={src} type={mimeType ?? undefined} onError={onError} />
        </video>
      )}
      <div className={s.shade} />
      {screen !== 'none' && fx > 0 && <div className={s.fx} />}
    </div>
  )
}
