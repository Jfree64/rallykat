'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import LinePrint from '../components/acid/LinePrint'
import s from './page.module.css'

const ID = 'oFf_s0E9qGU'
const TITLE = 'RallyKat NYC Teaser' // Its title on YouTube.

/** The video as a one-ink print of a still from it. YouTube's player only loads once it's played. */
export default function Video() {
  const [playing, setPlaying] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)

  // The button that had focus is gone.
  useEffect(() => {
    if (playing) frame.current?.focus()
  }, [playing])

  if (playing) {
    return (
      <div className={s.video}>
        <iframe
          ref={frame}
          src={`https://www.youtube-nocookie.com/embed/${ID}?autoplay=1`}
          title={TITLE}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    )
  }

  return (
    <button
      type="button"
      className={`${s.video} ${s.poster}`}
      aria-label={`Play video: ${TITLE}`}
      onClick={() => setPlaying(true)}
    >
      <LinePrint>
        <span className={s.still}>
          {/* Straight from YouTube, which already sizes it. The homepage opens on the first still. */}
          <Image src={`https://i.ytimg.com/vi/${ID}/maxres2.jpg`} alt="" width={1280} height={720} unoptimized />
        </span>
      </LinePrint>
      <span className={s.play}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 1l19 11L4 23z" />
        </svg>
        Play video
      </span>
    </button>
  )
}
