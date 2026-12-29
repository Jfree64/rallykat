import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CSSProperties } from 'react'
import { ImageResponse } from 'next/og'
import { fitLines, measure, type FittedLine } from '../components/acid/fitText'
import { liquidPath } from '../components/acid/LiquidPattern'
import { initials } from '../components/RiderProfile/RiderCover'
import { getHeadlineStats, type Stat } from '../components/RiderProfile/stats'
import { riderColorVars } from '../components/ProfileEditor/riderColor'
import type { PlayerRecord } from './sanity'

// The link preview for a rider: opengraph-image.tsx in /u/[username] and /players/[player]. It's
// the front of the card at the top of their page: the cover, the name printed across its edge, and
// the numbers in black on a sheet of their color.

export const CARD_SIZE = { width: 1200, height: 630 }

const MARGIN = 36
const ROW_HEIGHT = 178 // The strip along the bottom.
const NAME_GAP = 30 // Between the name and the strip.
const NAME_WIDTH = CARD_SIZE.width - MARGIN * 2
const LINE_GAP = 8
const RULE = 6
const TRACKING = -0.02
const CAPITAL = 0.714 // Nord's capitals, in em. Same as Fit.module.css.

const TIMEOUT_MS = 4000

const loadFont = () => readFile(join(process.cwd(), 'public/fonts/AntiqueOliveStd-NordItalic.otf'))

// next/og can't decode WebP, which is what uploads are saved as. sharp comes with Next, but if a
// host leaves it out the card still works without the photos.
async function loadImage(url: string | null, draw: (sharp: typeof import('sharp'), image: Buffer) => Promise<Buffer>) {
  if (!url) return null
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: 86400 } })
    if (!response.ok) return null
    const { default: sharp } = await import('sharp')
    const png = await draw(sharp, Buffer.from(await response.arrayBuffer()))
    return `data:image/png;base64,${png.toString('base64')}`
  } catch (error) {
    console.error('Error loading a photo for a link preview:', error)
    return null
  }
}

const loadPhoto = (url: string | null) =>
  loadImage(url, (sharp, image) => sharp(image).resize(ROW_HEIGHT * 2, ROW_HEIGHT * 2).png().toBuffer())

/** The bike as a halftone in one ink, like the cover of the page (see RiderCover.module.css). */
const loadCover = (url: string | null, ink: string, height: number) =>
  loadImage(url, async (sharp, image) => {
    const width = CARD_SIZE.width
    const dot = 5
    const screen = Buffer.alloc(width * height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const [dx, dy] = [((x + 0.5) % dot) - dot / 2, ((y + 0.5) % dot) - dot / 2]
        screen[y * width + x] = 128 + Math.round(110 * (Math.hypot(dx, dy) / (dot * 0.71) - 0.5) * 1.4)
      }
    }
    const { info } = await sharp(image).resize({ width }).toBuffer({ resolveWithObject: true })
    const tall = Math.max(height, info.height)
    const gray = await sharp(image)
      .resize(width, tall)
      // Bikes sit low in the frame.
      .extract({ left: 0, top: Math.round((tall - height) * 0.62), width, height })
      .removeAlpha()
      .greyscale()
      .linear(1.7, -50)
      .raw()
      .toBuffer({ resolveWithObject: true })
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16))
    const pixels = Buffer.alloc(width * height * 3)
    for (let i = 0; i < width * height; i++) {
      if (gray.data[i * gray.info.channels] > screen[i]) pixels.set([r, g, b], i * 3)
    }
    return sharp(pixels, { raw: { width, height, channels: 3 } }).png({ palette: true }).toBuffer()
  })

type SizedLine = FittedLine & { size: number }

/** The name in as few full-width lines as fit above the strip. */
function layOutName(name: string): { lines: SizedLine[]; height: number } {
  let layout = { lines: [] as SizedLine[], height: Infinity }
  for (const maxEm of [4, 6, 8, 11, 15, 22, 40]) {
    const lines = fitLines(name, maxEm, TRACKING).map((line) => ({ ...line, size: Math.min(300, NAME_WIDTH / line.em) }))
    const height = lines.reduce((sum, line) => sum + line.size * CAPITAL, LINE_GAP * (lines.length - 1))
    layout = { lines, height }
    if (height <= 250) break
  }
  return layout
}

/** A line of Nord exactly as tall as its capitals. There's no word-spacing here, so words are laid out one by one. */
function Line({ line, color }: { line: SizedLine; color: string }) {
  return (
    <div
      style={{
        display: 'flex',
        gap: line.size * 0.259,
        height: line.size * CAPITAL,
        marginLeft: -line.start * line.size,
        fontSize: line.size,
        lineHeight: 1,
        letterSpacing: TRACKING * line.size,
        whiteSpace: 'nowrap',
        color,
      }}
    >
      {line.text.split(' ').map((word, i) => (
        <div key={i} style={{ display: 'flex', marginTop: line.size * -0.06 }}>
          {word.toUpperCase()}
        </div>
      ))}
    </div>
  )
}

function Name({ lines, color, style }: { lines: SizedLine[]; color: string; style?: CSSProperties }) {
  return (
    <div style={{ position: 'absolute', display: 'flex', flexDirection: 'column', gap: LINE_GAP, ...style }}>
      {lines.map((line, i) => (
        <Line key={i} line={line} color={color} />
      ))}
    </div>
  )
}

const statText = (stat: Stat) => `${stat.value}${stat.suffix ?? ''}`

type Card = {
  name: string
  handle: string | null
  color: string | null
  avatarUrl: string | null
  bikeUrl?: string | null
  player: PlayerRecord | null
}

export async function riderCard({ name, handle, color, avatarUrl, bikeUrl = null, player }: Card): Promise<ImageResponse> {
  const ink = (riderColorVars(color) as Record<string, string>)['--rider-ink']
  const { lines, height: nameHeight } = layOutName(name)
  const nameTop = CARD_SIZE.height - MARGIN - ROW_HEIGHT - NAME_GAP - nameHeight
  // The cover ends halfway down the name.
  const edge = Math.round(nameTop + nameHeight / 2)
  const [font, photo, cover] = await Promise.all([loadFont(), loadPhoto(avatarUrl), loadCover(bikeUrl, ink, edge)])

  const mark = player?.handle || initials(name) || 'RK'
  const [lead, next] = getHeadlineStats(player).filter((stat) => stat.value > 0)
  const code = handle && handle !== name ? handle : null
  // Without results the handle takes the big box.
  const leadText = lead ? `${statText(lead)}${lead.unit ? ` ${lead.unit}` : ''}` : code
  const leadLine = leadText ? measure(leadText, TRACKING) : null
  const leadSize = leadLine ? Math.min(150, (lead ? 420 : 600) / leadLine.em) : 0
  // Black lines cut around the letters keep them readable on any cover.
  const keyline = Math.max(4, Math.min(...lines.map((line) => line.size)) * 0.04)
  const outline = Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)])

  return new ImageResponse(
    (
      <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', backgroundColor: ink, fontFamily: 'Nord' }}>
        <div
          style={{
            position: 'absolute', top: 0, left: 0, width: CARD_SIZE.width, height: edge, display: 'flex', overflow: 'hidden', backgroundColor: '#000',
          }}
        >
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG, not a page
            <img src={cover} alt="" width={CARD_SIZE.width} height={edge} />
          ) : (
            <svg width={CARD_SIZE.width} height={edge} viewBox={`0 0 ${CARD_SIZE.width} ${edge}`}>
              <path d={liquidPath(mark, CARD_SIZE.width, edge, 11)} fill={ink} />
            </svg>
          )}
          {outline.map(([x, y], i) => (
            <Name key={i} lines={lines} color="#000" style={{ left: MARGIN + x * keyline, top: nameTop + y * keyline }} />
          ))}
          <Name lines={lines} color={ink} style={{ left: MARGIN, top: nameTop }} />
        </div>
        <div
          style={{
            position: 'absolute', top: edge, left: 0, width: CARD_SIZE.width, height: CARD_SIZE.height - edge, display: 'flex', overflow: 'hidden',
          }}
        >
          <Name lines={lines} color="#000" style={{ left: MARGIN, top: nameTop - edge }} />
        </div>

        <div
          style={{
            position: 'absolute', left: MARGIN, bottom: MARGIN, width: NAME_WIDTH, height: ROW_HEIGHT, display: 'flex', border: `${RULE}px solid #000`,
          }}
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG, not a page
            <img src={photo} alt="" width={ROW_HEIGHT - RULE * 2} height={ROW_HEIGHT - RULE * 2} />
          ) : (
            <div
              style={{
                width: ROW_HEIGHT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 80, color: ink, backgroundColor: '#000',
              }}
            >
              {initials(name) || 'RK'}
            </div>
          )}
          {leadText && leadLine && (
            <div style={{ display: 'flex', alignItems: 'center', padding: '0 28px', backgroundColor: '#000', borderLeft: `${RULE}px solid ${ink}` }}>
              <Line line={{ ...leadLine, size: leadSize }} color={ink} />
            </div>
          )}
          {next && (
            <div
              style={{
                display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '16px 24px 20px', borderRight: `${RULE}px solid #000`,
              }}
            >
              <div style={{ display: 'flex', fontSize: 22, lineHeight: 1 }}>{next.label.toUpperCase()}</div>
              <Line line={{ ...measure(statText(next), TRACKING), size: 110 }} color="#000" />
            </div>
          )}
          <div
            style={{
              flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between', padding: '16px 24px 14px', fontSize: 30, lineHeight: 1,
            }}
          >
            <div style={{ display: 'flex', fontSize: code ? Math.min(30, 210 / measure(code).em) : 30 }}>{lead && code ? code.toUpperCase() : ''}</div>
            <div style={{ display: 'flex' }}>RALLYKAT</div>
          </div>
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
