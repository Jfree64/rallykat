import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Fit from '../../components/acid/Fit'
import { docHref, docSummary, getDoc, isUnwritten } from '../../lib/docs'
import DocBody from '../DocBody'
import PageList from '../PageList'
import ScrollTop from '../ScrollTop'
import s from '../docs.module.css'

export const revalidate = 60

// Render each page on first visit, then cache it (ISR).
export async function generateStaticParams() {
  return []
}

type Props = {
  params: Promise<{ slug: string }>
}

// Params arrive still percent-encoded.
async function loadDoc(params: Props['params']) {
  const { slug } = await params
  try {
    return await getDoc(decodeURIComponent(slug))
  } catch (error) {
    if (error instanceof URIError) return null
    throw error
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = await loadDoc(params).catch(() => null)
  if (!doc) return { title: 'Page not found' }
  const { page } = doc
  return {
    title: page.title,
    description: docSummary(page) ?? `${page.title}: how to run a RallyKat race.`,
    alternates: { canonical: docHref(page) },
    robots: isUnwritten(page) ? { index: false } : undefined,
  }
}

export default async function DocsArticle({ params }: Props) {
  const doc = await loadDoc(params)
  if (!doc) notFound()
  const { page, ancestors, previous, next } = doc

  return (
    <>
      <ScrollTop />
      <nav aria-label="Breadcrumb">
        <ol className={s.breadcrumb}>
          <li>
            <Link href="/docs">Docs</Link>
          </li>
          {ancestors.map((ancestor) => (
            <li key={ancestor.id}>
              <Link href={docHref(ancestor)}>{ancestor.title}</Link>
            </li>
          ))}
        </ol>
      </nav>
      <article>
        <div className={s.heading}>
          {/* Without the space before it, a slash can't end up on a line of its own. */}
          <Fit as="h1" className={s.title} print wide={13.5} narrow={9.5} label={page.title}>
            {page.title.replaceAll(' / ', '/ ')}
          </Fit>
        </div>
        {page.body && <DocBody value={page.body} />}
        {isUnwritten(page) && <p className={s.pending}>This page is coming soon.</p>}
        {page.children.length > 0 && (
          <section className={s.parts} aria-label="In this section">
            <PageList pages={page.children} />
          </section>
        )}
      </article>
      {(previous || next) && (
        <nav className={s.pager} aria-label="Previous and next page">
          {previous && (
            <Link href={docHref(previous)} className={s.previous}>
              <span>Previous</span> {previous.title}
            </Link>
          )}
          {next && (
            <Link href={docHref(next)} className={s.next}>
              <span>Next</span> {next.title}
            </Link>
          )}
        </nav>
      )}
    </>
  )
}
