import type { CSSProperties } from 'react'
import { measure } from '../acid/fitText'
import page from './index.module.css'

/** Pulled left by the gap Nord leaves before its first letter, so it lines up with the rules under it. */
export default function SectionTitle({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className={page.sectionTitle} style={{ '--start': measure(children).start } as CSSProperties}>
      {children}
    </h2>
  )
}
