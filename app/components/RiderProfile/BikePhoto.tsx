'use client'

import { useRef } from 'react'
import s from './index.module.css'

// The cover crops the bike, so this opens the whole photo. <dialog> handles focus and Escape.
export default function BikePhoto({ src, alt, caption }: { src: string; alt: string; caption: string | null }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const close = () => dialogRef.current?.close()

  return (
    <>
      <button type="button" className={s.viewBike} aria-haspopup="dialog" onClick={() => dialogRef.current?.showModal()}>
        View bike
      </button>
      <dialog
        ref={dialogRef}
        className={s.lightbox}
        aria-label={alt}
        // Clicks on the backdrop land on the dialog itself.
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <figure className={s.lightboxFigure}>
          {/* eslint-disable-next-line @next/next/no-img-element -- already resized on upload */}
          <img src={src} alt={alt} loading="lazy" />
          <figcaption className={s.lightboxBar}>
            <span>{caption}</span>
            <button type="button" className={s.button} onClick={close}>
              Close
            </button>
          </figcaption>
        </figure>
      </dialog>
    </>
  )
}
