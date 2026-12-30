export const dynamic = 'force-static'

// Separate from the site's manifest, so adding this to a home screen opens
// straight into race night.
const MANIFEST = {
  id: '/race-night',
  name: 'RallyKat race night',
  short_name: 'Race night',
  description: 'Run a RallyKat race night from your phone.',
  start_url: '/race-night',
  scope: '/race-night',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#000000',
  theme_color: '#000000',
  icons: [
    { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
    { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
  ],
}

export const GET = () =>
  new Response(JSON.stringify(MANIFEST), { headers: { 'Content-Type': 'application/manifest+json' } })
