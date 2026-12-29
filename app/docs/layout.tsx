import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { docHref, getDocs, isUnwritten, type DocPage } from '../lib/docs'
import Sidebar, { type SidebarItem } from './Sidebar'
import s from './docs.module.css'

export const metadata: Metadata = {
  title: { default: 'Docs', template: '%s · RallyKat Docs' },
}

// Just what the sidebar needs, so page text isn't sent to the browser twice.
const toItem = (page: DocPage): SidebarItem => ({
  id: page.id,
  title: page.title,
  href: isUnwritten(page) ? null : docHref(page),
  children: page.children.map(toItem),
})

export default async function DocsLayout({ children }: { children: ReactNode }) {
  const docs = await getDocs()
  return (
    <div className={s.layout}>
      <Sidebar items={docs.map(toItem)} />
      <main className={s.main} data-ink="paper">
        {children}
      </main>
    </div>
  )
}
