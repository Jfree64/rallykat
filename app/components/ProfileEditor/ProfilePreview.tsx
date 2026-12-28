import { getRacingStyle } from '../../lib/profile'
import RiderAvatar from './RiderAvatar'
import { riderColorVars } from './riderColor'
import s from './ProfilePreview.module.css'

export type ProfilePreviewData = {
  username: string
  display_name: string
  nickname: string
  bio: string
  emoji: string
  color: string
  racing_style: string
  bike_name: string
  hometown: string
  avatarUrl: string | null
  bikeUrl: string | null
}

// Compact card that mirrors the public profile, fed by unsaved form state.
export default function ProfilePreview({ data }: { data: ProfilePreviewData }) {
  const name = data.display_name.trim()
  const nickname = data.nickname.trim()
  const bio = data.bio.trim()
  const bikeName = data.bike_name.trim()
  const hometown = data.hometown.trim()
  const style = getRacingStyle(data.racing_style)
  const hasBike = Boolean(data.bikeUrl || bikeName)

  return (
    <div className={s.card} style={riderColorVars(data.color)}>
      <div className={s.identity}>
        <RiderAvatar
          src={data.avatarUrl}
          emoji={data.emoji || null}
          name={name || data.username || 'Rider'}
          size="lg"
        />
        <div className={s.names}>
          <p className={name ? s.name : `${s.name} ${s.placeholder}`}>{name || 'Your name'}</p>
          {nickname && <p className={s.nickname}>“{nickname}”</p>}
          <p className={data.username ? s.handle : `${s.handle} ${s.placeholder}`}>
            @{data.username || 'username'}
          </p>
        </div>
      </div>

      {style && (
        <p className={s.chip}>
          {style.label}
        </p>
      )}

      {(bio || hometown) && (
        <div className={s.about}>
          {bio && <p className={s.bio}>{bio}</p>}
          {hometown && <p className={s.meta}>Hometown · {hometown}</p>}
        </div>
      )}

      {hasBike && (
        <div className={s.bike}>
          {data.bikeUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- already resized on upload
            <img className={s.bikePhoto} src={data.bikeUrl} alt={bikeName ? `Bike: ${bikeName}` : 'Bike photo'} />
          )}
          {bikeName && (
            <p className={s.meta}>{bikeName}</p>
          )}
        </div>
      )}
    </div>
  )
}
