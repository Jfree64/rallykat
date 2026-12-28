import 'server-only'
import { headers } from 'next/headers'
import { OAUTH_PROVIDERS } from './supabase/config'

// Browsers built into other apps (Instagram, Facebook, TikTok…, Android WebView).
const IN_APP_BROWSER =
  /Instagram|FBAN|FBAV|FB_IAB|Messenger|musical_ly|BytedanceWebview|TikTok|Snapchat|Line\/|MicroMessenger|; wv\)/i

export function providersFor(userAgent: string | null, providers = OAUTH_PROVIDERS): string[] {
  // Google refuses to sign anyone in from an in-app browser, so leave those
  // riders the email options instead of a button that fails.
  return IN_APP_BROWSER.test(userAgent ?? '') ? providers.filter((p) => p !== 'google') : providers
}

// OAuth providers that will work in the visitor's browser.
export async function getOAuthProviders(): Promise<string[]> {
  return providersFor((await headers()).get('user-agent'))
}
