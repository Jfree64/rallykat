import { signInWithOAuthAction } from '../../auth/actions'
import SubmitButton from './SubmitButton'
import s from './auth.module.css'

const PROVIDER_LABELS: Record<string, string> = {
  apple: 'Apple',
  azure: 'Microsoft',
  bitbucket: 'Bitbucket',
  discord: 'Discord',
  facebook: 'Facebook',
  figma: 'Figma',
  github: 'GitHub',
  gitlab: 'GitLab',
  google: 'Google',
  kakao: 'Kakao',
  linkedin_oidc: 'LinkedIn',
  notion: 'Notion',
  slack_oidc: 'Slack',
  spotify: 'Spotify',
  twitch: 'Twitch',
  twitter: 'X',
  x: 'X',
  zoom: 'Zoom',
}

function providerLabel(provider: string) {
  return PROVIDER_LABELS[provider] ?? provider.charAt(0).toUpperCase() + provider.slice(1)
}

interface OAuthButtonsProps {
  /** From OAUTH_PROVIDERS; renders nothing when empty. */
  providers: string[]
  next: string
}

export default function OAuthButtons({ providers, next }: OAuthButtonsProps) {
  if (providers.length === 0) return null

  return (
    <form action={signInWithOAuthAction} className={s.stack}>
      <input type="hidden" name="next" value={next} />
      {providers.map((provider) => {
        const label = providerLabel(provider)
        return (
          <SubmitButton
            key={provider}
            name="provider"
            value={provider}
            variant="secondary"
            pendingLabel={`Opening ${label}…`}
          >
            Continue with {label}
          </SubmitButton>
        )
      })}
    </form>
  )
}
