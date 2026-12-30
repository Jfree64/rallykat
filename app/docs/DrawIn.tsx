'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isStill } from '../components/acid/motion'

/** A figure whose lines wait to be drawn until it's on screen. On a phone that's below the contents. */
export default function DrawIn({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  const [lines, setLines] = useState<'waiting' | 'drawing' | 'still'>('waiting')

  useEffect(() => {
    if (isStill()) {
      setLines('still')
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        setLines('drawing')
      },
      { threshold: 0.35 },
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])

  return (
    <figure ref={ref} className={className} data-lines={lines}>
      {children}
    </figure>
  )
}
