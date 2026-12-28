import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CSSProperties } from 'react'
import { ImageResponse } from 'next/og'
import { initials } from '../components/RiderProfile/RiderCover'
import { getHeadlineStats } from '../components/RiderProfile/stats'
import { riderColorVars } from '../components/ProfileEditor/riderColor'
import type { PlayerRecord } from './sanity'

// The link preview for a rider: opengraph-image.tsx in /u/[username] and /players/[player].

export const CARD_SIZE = { width: 1200, height: 630 }

const TIMEOUT_MS = 4000

const loadFont = () => readFile(join(process.cwd(), 'public/fonts/AntiqueOliveStd-NordItalic.otf'))

// next/og can't decode WebP, which is what uploads are saved as. sharp comes with Next, but if a
// host leaves it out the card still works without the photo.
async function loadPhoto(url: string | null): Promise<string | null> {
  if (!url) return null
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: 86400 } })
    if (!response.ok) return null
    const { default: sharp } = await import('sharp')
    const jpeg = await sharp(Buffer.from(await response.arrayBuffer())).resize(440, 440).jpeg().toBuffer()
    return `data:image/jpeg;base64,${jpeg.toString('base64')}`
  } catch (error) {
    console.error('Error loading a photo for a link preview:', error)
    return null
  }
}

type Card = {
  name: string
  handle: string | null
  color: string | null
  avatarUrl: string | null
  player: PlayerRecord | null
}

export async function riderCard({ name, handle, color, avatarUrl, player }: Card): Promise<ImageResponse> {
  const [font, photo] = await Promise.all([loadFont(), loadPhoto(avatarUrl)])
  const vars = riderColorVars(color) as Record<string, string>
  const accent = vars['--rider-color']
  const stats = getHeadlineStats(player).slice(0, 4)
  const circle: CSSProperties = {
    width: 250, height: 250, borderRadius: 125, border: `8px solid ${accent}`, flexShrink: 0,
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          color: '#fff',
          backgroundColor: '#000',
          backgroundImage: `linear-gradient(112deg, #000 45%, ${accent}99 130%)`,
          fontFamily: 'Nord',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 44 }}>
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG, not a page
            <img src={photo} alt="" width={250} height={250} style={circle} />
          ) : (
            <div
              style={{
                ...circle,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 92,
                color: vars['--rider-ink'],
              }}
            >
              {initials(name) || 'RK'}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
            <div
              style={{
                display: 'block',
                fontSize: name.length > 30 ? 48 : name.length > 16 ? 64 : 88,
                lineHeight: 1.05,
                textTransform: 'uppercase',
                wordBreak: 'break-word',
                lineClamp: 4,
              }}
            >
              {name}
            </div>
            {handle && handle !== name && <div style={{ marginTop: 16, fontSize: 32, color: vars['--rider-ink'] }}>{handle}</div>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 56 }}>
            {stats.map((stat) => (
              <div key={stat.label} style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', fontSize: 76, lineHeight: 1 }}>
                  {stat.value}
                  {stat.suffix && <span style={{ fontSize: 38 }}>{stat.suffix}</span>}
                </div>
                <div style={{ marginTop: 10, fontSize: 24, color: '#c4c4c4' }}>{stat.label}</div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', fontSize: 34 }}>RALLYKAT</div>
        </div>
      </div>
    ),
    {
      ...CARD_SIZE,
      fonts: [{ name: 'Nord', data: font, style: 'normal', weight: 400 }],
      // next/og defaults to a year, but results and photos change.
      headers: { 'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400' },
    },
  )
}
