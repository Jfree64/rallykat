'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import f from '../Form/form.module.css'
import s from './auth.module.css'

interface AuthHeadingProps {
  title: string
  subtitle?: ReactNode
  /** Move focus here when this view replaces another (e.g. "check your email"). */
  focusOnMount?: boolean
}

export default function AuthHeading({ title, subtitle, focusOnMount }: AuthHeadingProps) {
  const ref = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (focusOnMount) ref.current?.focus()
  }, [focusOnMount])

  return (
    <header className={s.header}>
      <h1 id="auth-heading" ref={ref} tabIndex={-1} className={`${f.title} ${s.heading}`}>
        {title}
      </h1>
      {subtitle && <p className={f.subtitle}>{subtitle}</p>}
    </header>
  )
}
