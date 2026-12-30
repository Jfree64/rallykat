'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Fit from '../acid/Fit'
import s from './index.module.css'

const CITIES = [
  { name: 'Worldwide', handle: 'rallykatworldwide' },
  { name: 'New York', handle: 'rallykat.nyc' },
  { name: 'Philadelphia', handle: 'rallykat.phl' },
  { name: 'Cologne', handle: 'rallykat.cgn' },
  { name: 'Mexico City', handle: 'rallykat.cdmx' },
]

export default function Footer() {
  const pathname = usePathname()
  // The map fills the window.
  if (pathname === '/map') return null

  return (
    <footer className={s.footer}>
      {/* The about page has just said all of this itself. */}
      {pathname !== '/about' && (
        <div className={s.columns}>
          <p className={s.pitch}>
            Open source, closed course bike racing.
            {pathname !== '/docs' && (
              <>
                {' '}
                <Link href="/docs">Run your own race</Link>
              </>
            )}
          </p>
          <ul className={s.cities} aria-label="RallyKat on Instagram">
            {CITIES.map(({ name, handle }) => (
              <li key={handle}>
                <a href={`https://www.instagram.com/${handle}/`} target="_blank" rel="noopener noreferrer">
                  <span className={s.city}>{name}</span>
                  <span className={s.handle}>@{handle}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Fit className={s.wordmark} slices={2} narrowSlices={4} wide={20} narrow={20}>
        RallyKat
      </Fit>
    </footer>
  )
}
