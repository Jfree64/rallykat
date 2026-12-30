import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { docHref, getDocs, isUnwritten, type DocPage } from '../lib/docs'
import Sidebar, { type SidebarItem } from './Sidebar'
import s from './docs.module.css'

export const metadata: Metadata = {
  title: { default: 'Docs', template: '%s · RallyKat Docs' },
}

// Just what the sidebar needs, so page text isn't sent to the browser twice. What's still to come is
// only listed on the overview.
const toItems = (pages: DocPage[]): SidebarItem[] =>
  pages
    .filter((page) => !isUnwritten(page))
    .map((page) => ({ id: page.id, title: page.title, href: docHref(page), children: toItems(page.children) }))

export default async function DocsLayout({ children }: { children: ReactNode }) {
  const docs = await getDocs()
  return (
    <div className={s.layout}>
      <Sidebar items={toItems(docs)} />
      {/* The sidebar's skip link lands here. */}
      <main id="article" className={`skip-target ${s.main}`} tabIndex={-1} data-ink="paper">
        {children}
      </main>
    </div>
  )
}
