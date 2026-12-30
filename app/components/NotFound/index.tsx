import Link from 'next/link'
import Fit from '../acid/Fit'
import LiquidPattern from '../acid/LiquidPattern'
import s from './index.module.css'

type Props = { title: string; text: string; href: string; link: string; ink?: string }

export default function NotFound({ title, text, href, link, ink = 'paper' }: Props) {
  return (
    <main className={s.page} data-ink={ink}>
      <Fit as="h1" className={s.title} print wide={12} narrow={5}>
        {title}
      </Fit>
      <LiquidPattern seed="not found" width={1200} height={400} stripes={24} className={s.pattern} />
      <div className={s.foot}>
        <p className={s.text}>{text}</p>
        <Link className={s.link} href={href}>
          {link}
        </Link>
      </div>
    </main>
  )
}
