'use server'

import type { Provider, SupabaseClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { canUseOwnGoogleFlow, startGoogleSignIn } from '../lib/google'
import { OAUTH_PROVIDERS } from '../lib/supabase/config'
import { createClient, getCurrentUser } from '../lib/supabase/server'
import { getSiteUrl } from '../lib/siteUrl'
import { authErrorPath } from './error/reasons'
import {
  NOT_CONFIGURED_MESSAGE,
  describeAuthError,
  getFormString,
  isDisclosableEmailError,
  logAuthError,
  validateEmail,
  validateNewPassword,
  weakPasswordMessage,
} from './errors'
import { authCallbackUrl, resolveNextPath, type AuthFormState, type AuthIntent } from './shared'

// New accounts always land on /account first, which doubles as onboarding.
const NEW_ACCOUNT_PATH = '/account'

function notConfigured(intent: AuthIntent, email?: string): AuthFormState {
  return { status: 'error', intent, email, message: NOT_CONFIGURED_MESSAGE }
}

// Magic links always land on /account, like sign-up confirmations: the
// templates in supabase/templates hard-code next=/account.
async function sendMagicLink(supabase: SupabaseClient, email: string, resent: boolean): Promise<AuthFormState> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    // Also creates an account for new addresses, so the link never dead-ends.
    options: { emailRedirectTo: authCallbackUrl(await getSiteUrl(), NEW_ACCOUNT_PATH), shouldCreateUser: true },
  })
  if (error) {
    logAuthError('magic link', error)
    if (isDisclosableEmailError(error)) {
      return {
        status: 'error',
        intent: 'magic_link',
        email,
        message: describeAuthError(error, 'Unable to send the link. Try again.'),
      }
    }
  }
  return {
    status: 'success',
    intent: 'magic_link',
    email,
    message: resent ? 'Sent another link. Use the newest email; older links stop working.' : undefined,
  }
}

async function sendConfirmation(supabase: SupabaseClient, email: string): Promise<AuthFormState> {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: authCallbackUrl(await getSiteUrl(), NEW_ACCOUNT_PATH) },
  })
  if (error) {
    logAuthError('resend confirmation', error)
    if (isDisclosableEmailError(error)) {
      return {
        status: 'error',
        intent: 'resend',
        email,
        needsConfirmation: true,
        message: describeAuthError(error, 'Unable to resend the email. Try again.'),
      }
    }
  }
  return {
    status: 'success',
    intent: 'resend',
    email,
    message: 'Sent another link. Use the newest email; older links stop working.',
  }
}

// Login form. The submit button's `intent` picks password sign-in, a magic
// link, or resending the confirmation email, so it all works without JS.
export async function signInAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const rawIntent = getFormString(formData, 'intent')
  const intent: AuthIntent = rawIntent === 'magic_link' || rawIntent === 'resend' ? rawIntent : 'password'
  const email = getFormString(formData, 'email').trim()
  const next = resolveNextPath(getFormString(formData, 'next'))

  const emailError = validateEmail(email)
  if (emailError) return { status: 'error', intent, email, fieldErrors: { email: emailError } }

  const supabase = await createClient()
  if (!supabase) return notConfigured(intent, email)

  if (intent === 'magic_link') return sendMagicLink(supabase, email, formData.has('resent'))
  if (intent === 'resend') return sendConfirmation(supabase, email)

  const password = getFormString(formData, 'password')
  if (!password) {
    return {
      status: 'error',
      intent,
      email,
      fieldErrors: { password: 'Enter your password, or get a sign-in link by email instead.' },
    }
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    if (error.code !== 'invalid_credentials') logAuthError('sign in', error)
    return {
      status: 'error',
      intent,
      email,
      needsConfirmation: error.code === 'email_not_confirmed',
      message: describeAuthError(error, 'Unable to sign in. Try again.'),
    }
  }

  // Not '/': that would purge every cached public page. /account is dynamic
  // anyway; any revalidatePath also clears the client router cache.
  revalidatePath('/account')
  redirect(next)
}

// Sign-up form, plus "resend email" on its check-your-inbox screen.
export async function signUpAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = getFormString(formData, 'email').trim()

  if (getFormString(formData, 'intent') === 'resend') {
    const emailError = validateEmail(email)
    if (emailError) return { status: 'error', intent: 'resend', email, message: emailError }
    const supabase = await createClient()
    if (!supabase) return notConfigured('resend', email)
    return sendConfirmation(supabase, email)
  }

  const intent: AuthIntent = 'signup'
  const password = getFormString(formData, 'password')

  const fieldErrors = { email: validateEmail(email), password: validateNewPassword(password) }
  if (fieldErrors.email || fieldErrors.password) return { status: 'error', intent, email, fieldErrors }

  const supabase = await createClient()
  if (!supabase) return notConfigured(intent, email)

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: authCallbackUrl(await getSiteUrl(), NEW_ACCOUNT_PATH) },
  })

  if (error) {
    switch (error.code) {
      // Same "check your email" screen as a new sign-up, so the form can't be
      // used to find out who has an account.
      case 'user_already_exists':
      case 'email_exists':
        return { status: 'success', intent, email }
      case 'weak_password':
        return { status: 'error', intent, email, fieldErrors: { password: weakPasswordMessage(error) } }
      case 'email_address_invalid':
        return { status: 'error', intent, email, fieldErrors: { email: 'Enter a valid email address.' } }
    }
    logAuthError('sign up', error)
    return {
      status: 'error',
      intent,
      email,
      message: describeAuthError(error, 'Unable to create your account. Try again.'),
    }
  }

  // Email confirmations are off, so the user is already signed in.
  if (data.session) {
    revalidatePath('/account')
    redirect(NEW_ACCOUNT_PATH)
  }

  return { status: 'success', intent, email }
}

export async function requestPasswordResetAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const intent: AuthIntent = 'reset'
  const email = getFormString(formData, 'email').trim()
  const emailError = validateEmail(email)
  if (emailError) return { status: 'error', intent, email, fieldErrors: { email: emailError } }

  const supabase = await createClient()
  if (!supabase) return notConfigured(intent, email)

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: authCallbackUrl(await getSiteUrl(), '/auth/update-password'),
  })
  if (error) {
    logAuthError('password reset', error)
    if (isDisclosableEmailError(error)) {
      return {
        status: 'error',
        intent,
        email,
        message: describeAuthError(error, 'Unable to send the email. Try again.'),
      }
    }
  }
  return { status: 'success', intent, email }
}

export async function updatePasswordAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const intent: AuthIntent = 'update_password'
  const password = getFormString(formData, 'password')
  const passwordError = validateNewPassword(password)
  if (passwordError) return { status: 'error', intent, fieldErrors: { password: passwordError } }

  const current = await getCurrentUser()
  if (!current) {
    return {
      status: 'error',
      intent,
      message: 'Your reset link has expired. Request a new one to set your password.',
    }
  }

  const { error } = await current.supabase.auth.updateUser({ password })
  if (error) {
    if (error.code === 'weak_password' || error.code === 'same_password') {
      return {
        status: 'error',
        intent,
        fieldErrors: { password: describeAuthError(error, weakPasswordMessage(error)) },
      }
    }
    logAuthError('update password', error)
    return {
      status: 'error',
      intent,
      message: describeAuthError(error, 'Unable to update your password. Try again.'),
    }
  }

  revalidatePath('/account')
  redirect('/account?password=updated')
}

// OAuth buttons. Redirects to the provider; Supabase sends the rider back to
// /auth/callback, which finishes the PKCE exchange. On the main site, Google
// skips Supabase's address and returns to /auth/google/callback instead.
export async function signInWithOAuthAction(formData: FormData): Promise<void> {
  const provider = getFormString(formData, 'provider').trim().toLowerCase()
  const next = resolveNextPath(getFormString(formData, 'next'))

  if (!OAUTH_PROVIDERS.includes(provider)) redirect(authErrorPath('oauth'))

  const supabase = await createClient()
  if (!supabase) redirect(authErrorPath('not_configured'))

  const origin = await getSiteUrl()
  if (provider === 'google' && canUseOwnGoogleFlow(origin)) redirect(await startGoogleSignIn(next))

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: provider as Provider,
    options: { redirectTo: authCallbackUrl(origin, next) },
  })
  if (error || !data.url) {
    logAuthError(`oauth ${provider}`, error)
    redirect(authErrorPath('oauth'))
  }

  redirect(data.url)
}
