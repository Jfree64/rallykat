import Link from 'next/link'
import { docHref, docSummary, isUnwritten, type DocPage } from '../lib/docs'
import s from './docs.module.css'

/** How the page starts or, when it only holds other pages, what's in it. */
const inside = (page: DocPage) =>
  docSummary(page) ??
  page.children
    .filter((child) => !isUnwritten(child))
    .map((child) => child.title)
    .join(', ')

/** A page's subpages, each with its opening paragraph. Ones with nothing written yet aren't linked. */
export default function PageList({ pages }: { pages: DocPage[] }) {
  return (
    <ul className={s.pageList}>
      {pages.map((page) => (
        <li key={page.id}>
          {isUnwritten(page) ? (
            <span className={s.unwritten}>{page.title}</span>
          ) : (
            <Link href={docHref(page)}>
              <span className={s.pageName}>{page.title}</span> <span className={s.pageStart}>{inside(page)}</span>
            </Link>
          )}
        </li>
      ))}
    </ul>
  )
}
