import type { Metadata, Viewport } from 'next'
import { Archivo, Fenix } from 'next/font/google'
import localFont from 'next/font/local'
import './globals.css'
import Footer from './components/Footer'
import Navbar from './components/Nav'

// Self-hosted at build time; exposed as CSS variables that globals.css maps to
// --font-text, --font-display and --font-fenix.
const archivo = Archivo({
  weight: 'variable',
  axes: ['wdth'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-archivo',
})

// Same font as public/fonts/AntiqueOliveStd-NordItalic.otf, which link previews read.
const nord = localFont({
  src: './fonts/nord.woff2',
  weight: '400',
  display: 'swap',
  adjustFontFallback: false,
  variable: '--font-nord',
})

// The Empire Fall season font. No page uses it right now, so don't preload it.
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
    <html lang="en" className={`${archivo.variable} ${nord.variable} ${fenix.variable}`}>
      <body className="body">
        <a className="skip-link" href="#content">
          Skip to content
        </a>
        <div className="app">
          <Navbar />
          <div id="content" className="skip-target" tabIndex={-1} />
          {children}
          <Footer />
        </div>
      </body>
    </html>
  )
}
