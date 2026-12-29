import Link from 'next/link'
import { docHref, isUnwritten, type DocPage } from '../lib/docs'
import s from './docs.module.css'

/** A page's subpages as a sheet of boxes. Ones with nothing written yet are listed but not linked. */
export default function PageList({ pages }: { pages: DocPage[] }) {
  return (
    <ul className={s.pageList}>
      {pages.map((page) => (
        <li key={page.id}>
          {isUnwritten(page) ? (
            <span className={s.unwritten}>
              {page.title} <span className={s.soon}>Soon</span>
            </span>
          ) : (
            <Link href={docHref(page)}>{page.title}</Link>
          )}
        </li>
      ))}
    </ul>
  )
}
