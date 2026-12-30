'use client'

import { useState } from 'react'
import { CITIES } from './cities'
import Globe from './Globe'
import s from './page.module.css'

const SQUARES = 10
// Only the lines inside. The outer ones are the panel's border, so they meet the list's.
const steps = Array.from({ length: SQUARES - 1 }, (_, i) => i + 1)

const instagram = (handle: string) => `https://www.instagram.com/${handle}/`

/** The globe, and the cities set like tour dates. Pointing at a city turns the globe to it. */
export default function LocalEvents() {
  const [active, setActive] = useState<number | null>(null)

  return (
    <section className={s.tour} aria-labelledby="local-events">
      <h2 id="local-events" className={s.tourTitle}>
        Local events
      </h2>
      <div className={s.world}>
        <svg
          className={s.grid}
          viewBox={`0 0 ${SQUARES} ${SQUARES}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path d={steps.map((i) => `M${i} 0V${SQUARES}M0 ${i}H${SQUARES}`).join('')} />
        </svg>
        <Globe cities={CITIES} active={active} className={s.globe} />
      </div>

      <ul className={s.cities}>
        {CITIES.map((city, i) => (
          <li
            key={city.name}
            className={s.city}
            onPointerEnter={() => setActive(i)}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
          >
            <a href={instagram(city.instagram)} className={s.cityLink}>
              <span className={s.cityName}>{city.name}</span> <span className={s.handle}>@{city.instagram}</span>
            </a>
            <p className={s.host}>
              Hosted by <a href={instagram(city.host.instagram)}>{city.host.name}</a>
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
