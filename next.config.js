/** @type {import('next/dist/shared/lib/image-config').RemotePattern[]} */
const remotePatterns = []

// Sanity image assets (scoped to this project when the ID is known).
const sanityProjectId = process.env.NEXT_PUBLIC_SANITY_ID
remotePatterns.push({
  protocol: 'https',
  hostname: 'cdn.sanity.io',
  pathname: sanityProjectId ? `/images/${sanityProjectId}/**` : '/images/**',
})

// Public Supabase Storage objects (profile pictures, bike photos).
if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
  try {
    const { protocol, hostname, port } = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
    remotePatterns.push({
      protocol: protocol === 'http:' ? 'http' : 'https',
      hostname,
      port,
      pathname: '/storage/v1/object/public/**',
    })
  } catch {
    console.warn('NEXT_PUBLIC_SUPABASE_URL is not a valid URL; Supabase Storage images won\'t load via next/image.')
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Netlify sets URL (the production site URL) at build time.
  env: {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || process.env.URL || '',
  },
  images: {
    remotePatterns,
  },
  // Read from disk by app/lib/riderCard.tsx, so it has to ship with the server functions.
  outputFileTracingIncludes: {
    '/**/opengraph-image': ['./public/fonts/*.otf'],
  },
}

module.exports = nextConfig
