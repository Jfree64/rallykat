import s from './RiderAvatar.module.css'

type Props = {
  src: string | null
  emoji: string | null
  name: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  /** Defer loading the photo until it's near the viewport (for long lists). */
  lazy?: boolean
  className?: string
}

// First user-perceived character, so a leading emoji isn't split in half.
function firstGrapheme(value: string): string {
  if (typeof Intl.Segmenter === 'function') {
    const [first] = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)
    return first?.segment ?? ''
  }
  return Array.from(value)[0] ?? ''
}

// Square photo framed in the inherited --rider-color, plus an emoji badge.
// Falls back to the emoji (or the name's first letter) when there's no photo.
export default function RiderAvatar({ src, emoji, name, size = 'md', lazy, className }: Props) {
  const initial = firstGrapheme(name.replace(/^@/, '').trim()).toUpperCase() || '?'

  return (
    <div className={`${s.avatar} ${s[size]} ${className ?? ''}`}>
      <div className={s.frame}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- already resized on upload
          <img
            className={s.photo}
            src={src}
            alt={`${name}’s profile photo`}
            loading={lazy ? 'lazy' : undefined}
          />
        ) : (
          <span className={emoji ? s.fallbackEmoji : s.fallbackInitial} aria-hidden="true">
            {emoji || initial}
          </span>
        )}
      </div>
      {src && emoji && (
        <span className={s.badge} aria-hidden="true">
          {emoji}
        </span>
      )}
    </div>
  )
}
