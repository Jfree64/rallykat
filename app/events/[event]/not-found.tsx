import Link from 'next/link'
import Fit from '../../components/acid/Fit'
import s from './page.module.css'

export default function EventNotFound() {
  return (
    <main className={s.eventPage} data-ink="orange">
      <Fit as="h1" className={s.title} print wide={9} narrow={5.5}>
        Event not found
      </Fit>
      <p className={s.back}>
        <Link href="/#events">All events</Link>
      </p>
    </main>
  )
}
