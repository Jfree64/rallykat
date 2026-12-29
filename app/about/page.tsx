import type { Metadata } from 'next'
import Link from 'next/link'
import Fit from '../components/acid/Fit'
import LocalEvents from './LocalEvents'
import Video from './Video'
import s from './page.module.css'

export const metadata: Metadata = {
  title: 'About',
  alternates: { canonical: '/about' },
}

export default function About() {
  return (
    <main className={s.about} data-ink="magenta">
      <Fit as="h1" className={s.title} print>
        About
      </Fit>

      <div className={s.text}>
        <p className={s.lead}>
          RallyKat is an open source, closed course bike race invented by{' '}
          <a href="https://www.instagram.com/rallykatworldwide/">Colin Valee</a>.
        </p>
        <p>
          Racing is head-to-head in a single-elimination bracket and takes place on a short course that is designed to
          be as fun to watch as it is to race.
        </p>
        <p>
          To run your own race, <Link href="/docs">read the docs</Link>.
        </p>
      </div>

      <LocalEvents />
      <Video />
    </main>
  )
}
