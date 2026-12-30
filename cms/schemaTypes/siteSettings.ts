import {CogIcon, TextIcon, VideoIcon} from '@sanity/icons'
import {createElement, Fragment} from 'react'
import {defineField, defineType, type FileValue, type ValidationContext} from 'sanity'

const API_VERSION = '2024-01-01'
const VIDEO_TYPES = ['video/mp4', 'video/webm']
const MAX_VIDEO_MB = 3
// The site never plays anything bigger (HeroVideo's MAX_VIDEO_BYTES), so block publishing it.
const HARD_MAX_VIDEO_MB = 8
const EVENT_INFO_FALLBACK =
  '@ PULASKI PLAYGROUND. REG OPENS AT 8 PM. RACING BEGINS AT 9 PM. 4-16+ PLAYERS. AGES 4+.'

const FFMPEG_VIDEO =
  'ffmpeg -i input.mov -t 15 -an -vf "scale=-2:360,fps=24" -c:v libx264 -preset slow -crf 30 -pix_fmt yuv420p -movflags +faststart hero.mp4'
const FFMPEG_POSTER = 'ffmpeg -i hero.mp4 -frames:v 1 -q:v 3 hero-poster.jpg'

// Inline <code> picks up Sanity UI's monospace style; one click selects the whole command.
const command = (text: string) => createElement('code', {style: {userSelect: 'all'}}, text)

type AssetInfo = {size?: number; mimeType?: string}

// Asset documents never change for a given _id, so each lookup only needs to happen once.
const assetInfoCache = new Map<string, Promise<AssetInfo | null>>()

function getAssetInfo(ref: string, context: ValidationContext): Promise<AssetInfo | null> {
  let info = assetInfoCache.get(ref)
  if (!info) {
    info = context
      .getClient({apiVersion: API_VERSION})
      .fetch<AssetInfo | null>('*[_id == $ref][0]{size, mimeType}', {ref})
    info.catch(() => assetInfoCache.delete(ref))
    assetInfoCache.set(ref, info)
  }
  return info
}

async function videoAssetInfo(
  value: FileValue | undefined,
  context: ValidationContext,
): Promise<AssetInfo | null> {
  const ref = value?.asset?._ref
  if (!ref) return null
  try {
    return await getAssetInfo(ref, context)
  } catch {
    return null // Can't reach the API; nothing useful to report.
  }
}

const formatMb = (bytes: number) => (bytes / 1e6).toFixed(1)

export default defineType({
  name: 'siteSettings',
  title: 'Site Settings',
  type: 'document',
  icon: CogIcon,
  groups: [
    {name: 'video', title: 'Homepage video', icon: VideoIcon, default: true},
    {name: 'text', title: 'Homepage text', icon: TextIcon},
  ],
  fieldsets: [
    {
      name: 'look',
      title: 'Look',
      description: 'The retro screen overlay and dimming laid over the video.',
    },
  ],
  fields: [
    defineField({
      name: 'heroVideo',
      title: 'Background video',
      type: 'file',
      group: 'video',
      description: createElement(
        Fragment,
        null,
        `Loops silently behind the homepage. Keep it tiny: ~360p or lower, an 8–20 s seamless loop, no audio, H.264 MP4 (or WebM), under 2–3 MB. Files over ${HARD_MAX_VIDEO_MB} MB can't be published (the site would show only the poster). The screen effect hides the low resolution. To convert any clip: `,
        command(FFMPEG_VIDEO),
        ' (-t sets the length in seconds; raise -crf to shrink it further).',
      ),
      options: {accept: 'video/mp4,video/webm'},
      validation: (rule) => [
        rule
          .custom(async (value, context) => {
            const asset = await videoAssetInfo(value, context)
            if (!asset?.size || asset.size <= HARD_MAX_VIDEO_MB * 1e6) return true
            return `This video is ${formatMb(asset.size)} MB. Videos over ${HARD_MAX_VIDEO_MB} MB don't play on the site, which shows only the poster. Re-encode it with the ffmpeg recipe above.`
          })
          .error(),
        rule
          .custom(async (value, context) => {
            const asset = await videoAssetInfo(value, context)
            if (!asset) return true

            const problems: string[] = []
            if (asset.mimeType && !VIDEO_TYPES.includes(asset.mimeType)) {
              problems.push(`This file is ${asset.mimeType}; use an H.264 MP4 or a WebM.`)
            }
            // Over the hard cap is already an error above.
            if (
              asset.size &&
              asset.size > MAX_VIDEO_MB * 1e6 &&
              asset.size <= HARD_MAX_VIDEO_MB * 1e6
            ) {
              problems.push(
                `This video is ${formatMb(asset.size)} MB; keep it under ${MAX_VIDEO_MB} MB so the homepage loads fast on phones.`,
              )
            }
            if (!problems.length) return true
            return `${problems.join(' ')} Re-encode it with the ffmpeg recipe above.`
          })
          .warning(),
      ],
    }),
    defineField({
      name: 'heroPoster',
      title: 'Poster image',
      type: 'image',
      group: 'video',
      description: createElement(
        Fragment,
        null,
        "A still shown instantly while the video loads, and instead of the video for visitors who prefer reduced motion or save data. Use the video's first frame so the swap is seamless: ",
        command(FFMPEG_POSTER),
      ),
      validation: (rule) =>
        rule
          .custom((value, context) => {
            const video = context.document?.heroVideo as FileValue | undefined
            if (!video?.asset || value?.asset) return true
            return 'Add a poster: it is shown instantly while the video loads and for reduced-motion/data-saver visitors.'
          })
          .warning(),
    }),
    defineField({
      name: 'screenEffect',
      title: 'Screen effect',
      type: 'string',
      group: 'video',
      fieldset: 'look',
      description: 'How the black and white video is drawn.',
      options: {
        list: [
          {title: 'CRT lines', value: 'crt'},
          {title: 'VHS tape', value: 'vhs'},
          {title: 'LCD pixel grid', value: 'lcd'},
          {title: 'None', value: 'none'},
        ],
        layout: 'radio',
      },
      initialValue: 'crt',
    }),
    defineField({
      name: 'effectIntensity',
      title: 'Effect intensity',
      type: 'number',
      group: 'video',
      fieldset: 'look',
      description: '0–100. Low is subtle, 100 is full arcade. Default 60.',
      hidden: ({parent}) => parent?.screenEffect === 'none',
      initialValue: 60,
      validation: (rule) => rule.min(0).max(100),
    }),
    defineField({
      name: 'videoDim',
      title: 'Video dimming',
      type: 'number',
      group: 'video',
      fieldset: 'look',
      description:
        '0–90. How much to darken the video. Default 40.',
      initialValue: 40,
      validation: (rule) => rule.min(0).max(90),
    }),
    defineField({
      name: 'heroHeadline',
      title: 'Homepage title',
      type: 'string',
      group: 'text',
      description:
        'The big line above the video. The next race is named below it, or it replaces "Next race TBA" when nothing is scheduled. Leave blank to show only the race. Keep it short so it fits on a phone.',
      validation: (rule) => rule.max(60),
    }),
    defineField({
      name: 'eventInfo',
      title: 'Event info',
      type: 'text',
      group: 'text',
      rows: 2,
      description: `The where-and-when line on the homepage. Leave blank to use the default: "${EVENT_INFO_FALLBACK}"`,
      validation: (rule) => rule.max(160),
    }),
  ],
  preview: {
    prepare: () => ({title: 'Site Settings', subtitle: 'Homepage video and text'}),
  },
})
