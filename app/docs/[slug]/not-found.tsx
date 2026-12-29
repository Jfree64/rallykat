import Link from 'next/link'
import Fit from '../../components/acid/Fit'
import s from '../docs.module.css'

export default function DocNotFound() {
  return (
    <>
      <div className={s.heading}>
        <Fit as="h1" className={s.title} print wide={13.5} narrow={9.5}>
          Page not found
        </Fit>
      </div>
      <div className={s.body}>
        <p>
          There’s no docs page here. It may have been renamed. <Link href="/docs">See all the docs</Link>.
        </p>
      </div>
    </>
  )
}
