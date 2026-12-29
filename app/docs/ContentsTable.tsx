import Link from 'next/link'
import Fit from '../components/acid/Fit'
import { docHref, isUnwritten, type DocPage } from '../lib/docs'
import s from './docs.module.css'

function Rows({ pages }: { pages: DocPage[] }) {
  return (
    <ul>
      {pages.map((page) => (
        <li key={page.id}>
          {isUnwritten(page) ? (
            <span className={`${s.contentsRow} ${s.unwritten}`}>
              {page.title} <span className={s.soon}>Soon</span>
            </span>
          ) : (
            <Link href={docHref(page)} className={s.contentsRow}>
              {page.title}
            </Link>
          )}
          {page.children.length > 0 && <Rows pages={page.children} />}
        </li>
      ))}
    </ul>
  )
}

const Name = ({ children }: { children: string }) => (
  <Fit className={s.contentsName} wide={8.5} narrow={10.5}>
    {children}
  </Fit>
)

/** Every page there is, ruled like the contents of a printed manual. */
export default function ContentsTable({ sections }: { sections: DocPage[] }) {
  return (
    <div className={s.contents}>
      {sections.map((section) => (
        <section key={section.id} className={s.contentsSection}>
          <h2>
            {isUnwritten(section) ? (
              <span className={`${s.contentsTitle} ${s.unwritten}`}>
                <Name>{section.title}</Name> <span className={s.soon}>Soon</span>
              </span>
            ) : (
              <Link href={docHref(section)} className={s.contentsTitle}>
                <Name>{section.title}</Name>
              </Link>
            )}
          </h2>
          {section.children.length > 0 && <Rows pages={section.children} />}
        </section>
      ))}
    </div>
  )
}
