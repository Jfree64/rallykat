'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { isStill, onStillChange } from '../acid/motion'
import type { BikeScene } from '../Bike/BikeScene'
import f from '../Form/form.module.css'
import OptionPicker from '../ProfileEditor/OptionPicker'
import { useIsOwner } from '../RiderProfile/useIsOwner'
import { CARD_HEIGHT, CARD_WIDTH, printBackdrop, printCard, type Fonts } from './art'
import type { Card } from './card'
import { CardFileError, makeGif, makePicture, makeVideo, type FileKind } from './files'
import { LOOP_SECONDS, loopPose, nearestTurn, type Pose } from './loop'
import { BIKE_PIXELS, createCardScene, type CardScene } from './scene'
import { SHAPES, type Shape } from './shapes'
import s from './index.module.css'

type Side = 'front' | 'back'

const KINDS: { value: FileKind; label: string }[] = [
  { value: 'picture', label: 'Picture' },
  { value: 'gif', label: 'GIF' },
  { value: 'video', label: 'Video' },
]
const SIDES: { value: Side; label: string }[] = [
  { value: 'front', label: 'Front' },
  { value: 'back', label: 'Back' },
]
const SHAPE_OPTIONS = SHAPES.map(({ value, label, width, height }) => ({
  value,
  label,
  icon: (
    <svg className={s.shape} viewBox="0 0 1080 1920" aria-hidden="true" focusable="false">
      <rect y={(1920 - height) / 2} width={width} height={height} fill="currentColor" />
    </svg>
  ),
}))

// The light a picture is taken in: low, so the rainbows stay off the face, with enough shine to see it's foil.
const STILL: Pose = { turn: 0, leanX: 0, leanY: 0, lightX: -290, lightY: 400, shine: 0.45, lift: 0, bike: 0 }
const HOVER_LEAN = 0.17
const HOVER_LIFT = 50
const MAX_PIXEL_RATIO = 2

const stillPose = (side: Side): Pose => ({ ...STILL, turn: side === 'back' ? Math.PI : 0 })

/** Same colors as the canvas, loaded without the page's cookies. Null when there's no photo or it won't load. */
async function loadPhoto(url: string | null): Promise<ImageBitmap | null> {
  if (!url) return null
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await createImageBitmap(await response.blob())
  } catch (error) {
    console.error('Error loading the photo for a card:', error)
    return null
  }
}

async function loadFonts(element: HTMLElement, text: string): Promise<Fonts> {
  const style = getComputedStyle(element)
  const display = style.getPropertyValue('--font-display').trim() || 'sans-serif'
  const family = style.getPropertyValue('--font-text').trim() || 'sans-serif'
  const faces = [`64px ${display}`, `800 expanded 32px ${family}`, `650 condensed 32px ${family}`]
  await Promise.all(faces.map((face) => document.fonts.load(face, text).catch(() => [])))
  return { display, text: family }
}

type Props = {
  card: Card
  profileId: string
  hasNumber: boolean
  /** They may have results, but they didn't load. */
  resultsFailed: boolean
}

/** Shows a rider's card the way it will look on Instagram, and saves it as a picture, a GIF or a video. */
export default function CardMaker({ card, profileId, hasNumber, resultsFailed }: Props) {
  const [shapeName, setShapeName] = useState<Shape['value']>('story')
  const [kind, setKind] = useState<FileKind>('picture')
  const [side, setSide] = useState<Side>('front')
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [file, setFile] = useState<{ file: File; url: string } | null>(null)

  const shape = SHAPES.find(({ value }) => value === shapeName) ?? SHAPES[0]
  const working = progress !== null
  const isOwner = useIsOwner(profileId)
  const [copied, setCopied] = useState('')

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<CardScene | null>(null)
  const fontsRef = useRef<Fonts | null>(null)
  const jobRef = useRef<AbortController | null>(null)
  // What the animation reads. It runs outside of React, up to 120 times a second.
  const live = useRef({
    pose: stillPose('front'),
    clock: 0,
    pointer: null as { x: number; y: number } | null,
    kind: 'picture' as FileKind,
    side: 'front' as Side,
    busy: false,
    wake: () => {},
  })

  // Print the card and set it up. The bike's 3D code is big, so it comes after and the card doesn't wait for it.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    let bike: BikeScene | null = null
    setStatus('loading')

    async function start(canvas: HTMLCanvasElement) {
      const text = `${card.name}${card.corner}${card.style ?? ''}0123456789`
      const [fonts, photo] = await Promise.all([loadFonts(canvas, text), loadPhoto(card.avatarUrl)])
      if (cancelled) return photo?.close()
      const art = printCard(card, photo, fonts)
      photo?.close()
      const scene = createCardScene(canvas, art, card)
      // They're on the graphics card now, and Safari limits total canvas memory.
      for (const sheet of Object.values(art)) sheet.width = sheet.height = 0
      if (!scene) return setStatus('failed')
      sceneRef.current = scene
      fontsRef.current = fonts

      if (card.build) {
        try {
          const { createBikeScene, REST_ANGLE } = await import('../Bike/BikeScene')
          if (cancelled) return
          bike = createBikeScene(BIKE_PIXELS)
          await bike.setBuild(card.build)
          if (cancelled) return
          scene.setBike(bike, REST_ANGLE)
        } catch (error) {
          console.error('Error loading the 3D bike for a card:', error)
        }
      }
      if (!cancelled) setStatus('ready')
    }

    start(canvas).catch((error) => {
      console.error('Error making the card:', error)
      if (!cancelled) setStatus('failed')
    })
    const onLost = () => setStatus('failed')
    canvas.addEventListener('webglcontextlost', onLost)
    return () => {
      cancelled = true
      canvas.removeEventListener('webglcontextlost', onLost)
      jobRef.current?.abort()
      bike?.dispose()
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [card])

  // The preview.
  useEffect(() => {
    const canvas = canvasRef.current
    const scene = sceneRef.current
    const fonts = fontsRef.current
    if (status !== 'ready' || !canvas || !scene || !fonts) return
    const backdrop = printBackdrop(card, shape, fonts)
    scene.setShape(shape, backdrop)
    backdrop.width = backdrop.height = 0

    const state = live.current
    let frame = 0
    let last = 0

    const step = (now: number) => {
      frame = 0
      if (state.busy) return
      const seconds = last ? Math.min((now - last) / 1000, 0.05) : 0
      last = now
      const { pose, pointer } = state
      const still = isStill()
      const playing = state.kind !== 'picture' && !still
      // It holds still under the pointer, so it can be looked at.
      if (playing && !pointer) state.clock = (state.clock + seconds) % LOOP_SECONDS

      const goal = state.kind === 'picture' ? stillPose(state.side) : loopPose(state.clock)
      if (pointer) {
        goal.leanX = still ? 0 : pointer.x * HOVER_LEAN
        goal.leanY = still ? 0 : pointer.y * HOVER_LEAN * 0.8
        goal.lightX = (pointer.x * CARD_WIDTH) / 2
        goal.lightY = (pointer.y * CARD_HEIGHT) / 2
        goal.shine = 1
        goal.lift = still ? 0 : HOVER_LIFT
      }
      goal.turn = nearestTurn(goal.turn, pose.turn)
      goal.bike = nearestTurn(goal.bike, pose.bike)

      let moving = playing
      for (const key of Object.keys(goal) as (keyof Pose)[]) {
        const time = key === 'turn' ? 0.14 : pointer ? 0.055 : 0.13
        const next = still ? goal[key] : pose[key] + (goal[key] - pose[key]) * (1 - Math.exp(-seconds / time))
        const size = key === 'lightX' || key === 'lightY' || key === 'lift' ? 1000 : 1
        const close = Math.abs(goal[key] - next) < 0.0005 * size
        pose[key] = close ? goal[key] : next
        if (!close) moving = true
      }

      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
      const width = Math.round(canvas.clientWidth * ratio)
      if (width) scene.draw(pose, width, Math.round((width * shape.height) / shape.width))
      if (moving && !document.hidden) frame = requestAnimationFrame(step)
      else last = 0
    }

    state.wake = () => {
      if (!frame) frame = requestAnimationFrame(step)
    }
    state.wake()
    const resize = new ResizeObserver(state.wake)
    resize.observe(canvas)
    document.addEventListener('visibilitychange', state.wake)
    const stopWatching = onStillChange(state.wake)
    return () => {
      cancelAnimationFrame(frame)
      state.wake = () => {}
      resize.disconnect()
      document.removeEventListener('visibilitychange', state.wake)
      stopWatching()
    }
  }, [status, card, shape])

  const save = useCallback(
    (blob: Blob, name: string) => {
      const file = new File([blob], `rallykat-${card.username}-${name}`, { type: blob.type })
      setFile({ file, url: URL.createObjectURL(file) })
    },
    [card.username],
  )

  // Every change starts over. A picture is quick, so it's made right away: phones only open the share sheet
  // straight from a tap, without waiting for a file.
  useEffect(() => {
    const state = live.current
    state.kind = kind
    state.side = side
    if (kind !== 'picture') state.clock = 0
    state.wake()
    setFile(null)
    setError(null)
    const scene = sceneRef.current
    const canvas = canvasRef.current
    if (status !== 'ready' || kind !== 'picture' || !scene || !canvas) return

    let cancelled = false
    scene.draw(stillPose(side), shape.width, shape.height)
    makePicture(canvas)
      .then((blob) => {
        if (!cancelled) save(blob, `${shape.value}-${side}.png`)
      })
      .catch((error) => {
        console.error('Error making the picture:', error)
        if (!cancelled) setError(error instanceof CardFileError ? error.message : 'Unable to make the picture. Try again.')
      })
    return () => {
      cancelled = true
    }
  }, [status, kind, side, shape, save])

  useEffect(() => () => {
    if (file) URL.revokeObjectURL(file.url)
  }, [file])

  async function make() {
    const scene = sceneRef.current
    const canvas = canvasRef.current
    if (!scene || !canvas || kind === 'picture') return
    const job = new AbortController()
    jobRef.current = job
    live.current.busy = true
    setError(null)
    setProgress(0)
    try {
      const options = {
        shape,
        signal: job.signal,
        onProgress: setProgress,
        // Drawn on the preview, so it shows how far along it is.
        draw: (seconds: number, width: number, height: number) => {
          scene.draw(loopPose(seconds), width, height)
          return canvas
        },
      }
      const blob = kind === 'gif' ? await makeGif(options) : await makeVideo(options)
      save(blob, `${shape.value}.${kind === 'gif' ? 'gif' : 'mp4'}`)
    } catch (error) {
      if (job.signal.aborted) return
      console.error('Error making the card file:', error)
      setError(error instanceof CardFileError ? error.message : `Unable to make the ${kind === 'gif' ? 'GIF' : 'video'}. Try again.`)
    } finally {
      live.current.busy = false
      live.current.clock = 0
      live.current.pose = loopPose(0)
      live.current.wake()
      setProgress(null)
    }
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType !== 'mouse') return
    const box = e.currentTarget.getBoundingClientRect()
    const unit = (box.width / shape.width) * (shape.cardWidth / CARD_WIDTH)
    const x = (e.clientX - box.left - box.width / 2) / unit / (CARD_WIDTH / 2)
    const y = (e.clientY - box.top - (box.height * shape.cardMiddle) / shape.height) / unit / (CARD_HEIGHT / 2)
    live.current.pointer = Math.abs(x) <= 1 && Math.abs(y) <= 1 ? { x, y } : null
    live.current.wake()
  }

  function onPointerLeave() {
    live.current.pointer = null
    live.current.wake()
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(`/u/${card.username}`, window.location.origin).href)
      setCopied('Link copied')
    } catch {
      setCopied('Couldn’t copy the link')
    }
  }

  const noun = kind === 'gif' ? 'GIF' : kind
  const canShare = Boolean(file && navigator.canShare?.({ files: [file.file] }))
  const share = () => {
    if (!file) return
    // Rejects when someone closes the share sheet.
    navigator.share({ files: [file.file] }).catch(() => {})
  }

  return (
    <div className={s.maker} style={{ '--ink': card.ink, '--ink-on': '#000', '--accent': card.ink } as CSSProperties}>
      <div className={s.stage}>
        <canvas
          ref={canvasRef}
          className={status === 'ready' ? `${s.canvas} ${s.ready}` : s.canvas}
          style={{ '--shape': shape.width / shape.height } as CSSProperties}
          role="img"
          aria-label={`${card.name}’s rider card`}
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
        />
        {status !== 'ready' && (
          <p className={s.message} role="status">
            {status === 'loading' ? 'Printing your card…' : 'This browser couldn’t draw your card. Try the latest Chrome, Edge or Safari.'}
          </p>
        )}
      </div>

      <div className={s.panel}>
        <fieldset className={s.options} disabled={working}>
          <legend className={f.srOnly}>Card options</legend>
          <div className={s.option}>
            <OptionPicker
              id="card-shape"
              name="card-shape"
              label="For"
              options={SHAPE_OPTIONS}
              value={shapeName}
              onChange={(value) => setShapeName(value as Shape['value'])}
            />
          </div>
          <div className={s.option}>
            <OptionPicker
              id="card-kind"
              name="card-kind"
              label="Save as"
              options={KINDS}
              value={kind}
              onChange={(value) => setKind(value as FileKind)}
            />
          </div>
          {kind === 'picture' && (
            <div className={s.option}>
              <OptionPicker
                id="card-side"
                name="card-side"
                label="Side"
                options={SIDES}
                value={side}
                onChange={(value) => setSide(value as Side)}
              />
            </div>
          )}
        </fieldset>

        <div className={s.notes}>
          {kind === 'gif' && <p>Instagram doesn’t play GIFs. Pick Video for posts and stories.</p>}
          {shapeName === 'story' && <p>There’s room under the card for a link sticker.</p>}
          {isOwner && !hasNumber && (
            <p>
              Your initials are in the corner until you <Link className={f.link} href="/account#basics">pick a race number</Link>.
            </p>
          )}
          {resultsFailed && <p>The results didn’t load, so they’re missing from the back. Refresh the page to try again.</p>}
          <p className={s.copy}>
            <button type="button" className={f.button} onClick={copyLink}>
              Copy profile link
            </button>
            <span role="status">{copied}</span>
          </p>
        </div>

        {error && (
          <p className={f.formError} role="alert">
            {error}
          </p>
        )}

        <div className={s.actions}>
          {working ? (
            <>
              <p className={s.progress}>
                <label htmlFor="card-progress">Making your {noun}</label>
                <progress id="card-progress" value={progress} />
              </p>
              <button type="button" className={s.button} onClick={() => jobRef.current?.abort()}>
                Cancel
              </button>
            </>
          ) : kind === 'picture' || file ? (
            <>
              <a
                className={`${s.button} ${s.primary}`}
                href={file?.url}
                download={file?.file.name}
                aria-disabled={!file || undefined}
              >
                Download {noun}
              </a>
              {canShare && (
                <button type="button" className={s.button} onClick={share}>
                  Share
                </button>
              )}
            </>
          ) : (
            <button type="button" className={`${s.button} ${s.primary}`} disabled={status !== 'ready'} onClick={make}>
              Make {noun}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
