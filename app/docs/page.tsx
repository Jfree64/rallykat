import type { Metadata } from 'next'
import Fit from '../components/acid/Fit'
import { getDocs } from '../lib/docs'
import BracketWheel from './BracketWheel'
import ContentsTable from './ContentsTable'
import ScrollTop from './ScrollTop'
import s from './docs.module.css'

export const revalidate = 60

export const metadata: Metadata = {
  title: 'Docs',
  description: 'How to run a RallyKat race: format, materials, course design and promotion.',
  alternates: { canonical: '/docs' },
}

export default async function DocsPage() {
  const sections = await getDocs()
  return (
    <div className={s.overview}>
      <ScrollTop />
      <Fit as="h1" className={s.cover} print>
        Docs
      </Fit>
      <div className={s.sheet}>
        <div className={s.front}>
          <p className={s.purpose}>How to run a RallyKat race.</p>
          <BracketWheel />
        </div>
        <ContentsTable sections={sections} />
      </div>
    </div>
  )
}
