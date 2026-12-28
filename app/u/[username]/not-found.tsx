import Link from 'next/link'
import f from '../../components/Form/form.module.css'
import s from './not-found.module.css'

export default function RiderNotFound() {
  return (
    <main className={s.page}>
      <div className={s.card}>
        <h1 className={s.title}>Profile not found</h1>
        <p className={s.text}>Check the username and try again.</p>
        <div className={s.actions}>
          <Link className={f.buttonPrimary} href="/players">
            Browse players
          </Link>
        </div>
      </div>
    </main>
  )
}
