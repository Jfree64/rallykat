import { describeGear } from '../../lib/bike'
import { bikeTitle, getRacingStyle, shownNickname } from '../../lib/profile'
import Fit from '../acid/Fit'
import RiderCover, { initials } from '../RiderProfile/RiderCover'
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
  bike_brand: string
  bike_name: string
  hometown: string
  gear_chainring: string
  gear_cog: string
  avatarUrl: string | null
  bikeUrl: string | null
}

// The front of the public profile, small, fed by unsaved form state.
export default function ProfilePreview({ data }: { data: ProfilePreviewData }) {
  const name = data.display_name.trim()
  const nickname = shownNickname(name, data.nickname)
  const bio = data.bio.trim()
  const bikeName = bikeTitle(data)
  const hometown = data.hometown.trim()
  const gear = describeGear(data.gear_chainring, data.gear_cog)
  const style = getRacingStyle(data.racing_style)

  const facts = [
    { label: 'Hometown', value: hometown },
    { label: 'Bike', value: bikeName },
    { label: 'Gear', value: gear && `${gear.ratio} (${gear.teeth})` },
  ].filter((fact) => fact.value)

  return (
    <div className={s.card} style={riderColorVars(data.color)}>
      <RiderCover
        src={data.bikeUrl}
        alt={bikeName ? `Bike: ${bikeName}` : 'Bike photo'}
        mark={data.username || initials(name) || 'RK'}
        className={s.cover}
      />
      <div className={s.sheet}>
        <p className={name ? s.name : `${s.name} ${s.placeholder}`}>
          <Fit wide={7} narrow={7}>
            {name || 'Your name'}
          </Fit>
        </p>

        <div className={s.license}>
          <RiderAvatar
            src={data.avatarUrl}
            emoji={data.emoji || null}
            name={name || data.username || 'Rider'}
            size="lg"
            className={s.avatar}
          />
          <div className={s.identity}>
            <div className={s.names}>
              {nickname && <p className={s.nickname}>“{nickname}”</p>}
              <p className={data.username ? s.handle : `${s.handle} ${s.placeholder}`}>@{data.username || 'username'}</p>
            </div>
            {style && <p className={s.style}>{style.label}</p>}
          </div>
        </div>

        {facts.length > 0 && (
          <dl className={s.facts}>
            {facts.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}

        {bio && <p className={s.bio}>{bio}</p>}
      </div>
    </div>
  )
}
