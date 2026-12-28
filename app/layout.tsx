import type { Metadata, Viewport } from 'next'
import { Fenix, Source_Code_Pro } from 'next/font/google'
import './globals.css'
import Navbar from './components/Nav'

// Self-hosted at build time; exposed as CSS variables that globals.css maps to
// --font-mono and --font-fenix.
const sourceCodePro = Source_Code_Pro({
  weight: 'variable',
  style: ['normal', 'italic'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-source-code-pro',
})

// Only one leaderboard theme uses Fenix, so don't preload it on every page.
const fenix = Fenix({
  weight: '400',
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  variable: '--font-fenix-family',
})

const DESCRIPTION =
  'RallyKat is an open source, closed course bike race: head-to-head, single-elimination heats on a short course built to be as fun to watch as it is to race.'

function siteUrl(): URL | undefined {
  const value = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (!value) return undefined
  try {
    return new URL(value)
  } catch {
    return undefined
  }
}

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: {
    default: 'RallyKat',
    template: '%s · RallyKat',
  },
  description: DESCRIPTION,
  applicationName: 'RallyKat',
  // og:title/description are left out on purpose: link previews then fall back
  // to each page's <title> and description instead of repeating the site's.
  openGraph: {
    type: 'website',
    siteName: 'RallyKat',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary',
  },
}

export const viewport: Viewport = {
  themeColor: '#000000',
  colorScheme: 'dark',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${sourceCodePro.variable} ${fenix.variable}`}>
      <body className="body">
        <a className="skip-link" href="#content">
          Skip to content
        </a>
        <div className="app">
          <Navbar />
          <div id="content" className="skip-target" tabIndex={-1} />
          {children}
        </div>
      </body>
    </html>
  )
}
