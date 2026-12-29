'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import Fit from '../acid/Fit'
import s from './auth.module.css'

interface AuthHeadingProps {
  title: string
  subtitle?: ReactNode
  /** Move focus here when this view replaces another (e.g. "check your email"). */
  focusOnMount?: boolean
}

export default function AuthHeading({ title, subtitle, focusOnMount }: AuthHeadingProps) {
  const ref = useRef<HTMLHeadingElement>(null)
  // Long ones get smaller type, so they don't push everything else off the screen.
  const lineWidth = title.length > 14 ? 10 : 8

  useEffect(() => {
    if (focusOnMount) ref.current?.focus()
  }, [focusOnMount])

  return (
    <header className={s.header}>
      <h1 id="auth-heading" ref={ref} tabIndex={-1} className={s.heading}>
        <Fit print wide={lineWidth} narrow={lineWidth}>
          {title}
        </Fit>
      </h1>
      {subtitle && <p className={s.subtitle}>{subtitle}</p>}
    </header>
  )
}
