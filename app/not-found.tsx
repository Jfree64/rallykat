import type { Metadata } from 'next'
import NotFound from './components/NotFound'

export const metadata: Metadata = { title: 'Page not found' }

export default function PageNotFound() {
  return <NotFound title="Page not found" text="Check the link and try again." href="/" link="See the races" ink="orange" />
}
