import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import s from './shell.module.css'

export const metadata: Metadata = {
  title: 'Race night',
  description: 'Run a RallyKat race night from your phone.',
  robots: { index: false, follow: false },
  manifest: '/race-night/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Race night', statusBarStyle: 'black' },
  icons: { apple: '/apple-touch-icon.png' },
}

export const viewport: Viewport = {
  themeColor: '#000000',
  colorScheme: 'dark',
  // Lets the bottom bar sit clear of the home indicator.
  viewportFit: 'cover',
}

export default function RaceNightLayout({ children }: { children: ReactNode }) {
  return <main className={s.shell} data-ink="orange">{children}</main>
}
