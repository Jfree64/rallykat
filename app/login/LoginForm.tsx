'use client'

import Link from 'next/link'
import { useActionState, useRef, useState } from 'react'
import { signInAction } from '../auth/actions'
import { INITIAL_AUTH_STATE } from '../auth/shared'
import AuthHeading from '../components/Auth/AuthHeading'
import CheckEmail, { EmailAddress } from '../components/Auth/CheckEmail'
import { EmailField, PasswordField } from '../components/Auth/fields'
import FormMessage from '../components/Auth/FormMessage'
import OAuthButtons from '../components/Auth/OAuthButtons'
import SubmitButton from '../components/Auth/SubmitButton'
import { useFocusInvalid } from '../components/Auth/useFocusInvalid'
import s from '../components/Auth/auth.module.css'
import f from '../components/Form/form.module.css'

interface LoginFormProps {
  next: string
  providers: string[]
}

export default function LoginForm(props: LoginFormProps) {
  // Remounting resets the action state ("use a different email").
  const [attempt, setAttempt] = useState(0)
  return <LoginFlow key={attempt} {...props} onReset={() => setAttempt((n) => n + 1)} />
}

function LoginFlow({ next, providers, onReset }: LoginFormProps & { onReset: () => void }) {
  const [state, formAction] = useActionState(signInAction, INITIAL_AUTH_STATE)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusInvalid(formRef, state)

  const nextQuery = next === '/account' ? '' : `?next=${encodeURIComponent(next)}`

  if (state.status === 'success' && state.intent === 'magic_link') {
    return (
      <CheckEmail
        resetHref={`/login${nextQuery}`}
        resetLabel="Back to sign in"
        onReset={onReset}
        actions={
          <form action={formAction} className={s.stack}>
            <input type="hidden" name="intent" value="magic_link" />
            <input type="hidden" name="resent" value="1" />
            <input type="hidden" name="email" value={state.email ?? ''} />
            <input type="hidden" name="next" value={next} />
            <FormMessage status={state.status} message={state.message} />
            <SubmitButton variant="secondary" pendingLabel="Sending…">
              Send another link
            </SubmitButton>
          </form>
        }
      >
        Sign-in link sent to <EmailAddress>{state.email}</EmailAddress>. It expires in an hour.
      </CheckEmail>
    )
  }

  return (
    <>
      <AuthHeading title="Sign in" />

      {providers.length > 0 && (
        <div className={s.alternatives}>
          <OAuthButtons providers={providers} next={next} />
          <div className={f.divider}>or</div>
        </div>
      )}

      <form ref={formRef} action={formAction} className={f.form}>
        <input type="hidden" name="next" value={next} />
        <FormMessage status={state.status} message={state.message} />

        <EmailField defaultValue={state.email} error={state.fieldErrors?.email} autoFocus={providers.length === 0} />
        <PasswordField
          autoComplete="current-password"
          error={state.fieldErrors?.password}
          footer={
            <div className={s.fieldFooter}>
              <Link href="/forgot-password" className={`${f.link} ${s.inlineLink}`}>
                Forgot password?
              </Link>
            </div>
          }
        />

        {/* First submit button = what Enter does, so "Sign in" stays first. */}
        <SubmitButton name="intent" value="password" pendingLabel="Signing in…">
          Sign in
        </SubmitButton>

        {state.needsConfirmation && (
          <SubmitButton name="intent" value="resend" variant="secondary" pendingLabel="Sending…">
            Resend confirmation email
          </SubmitButton>
        )}

        <div className={f.divider}>or</div>

        <SubmitButton name="intent" value="magic_link" variant="secondary" pendingLabel="Sending link…">
          Email me a sign-in link
        </SubmitButton>
      </form>

      <p className={s.switch}>
        No account?{' '}
        <Link href={`/signup${nextQuery}`} className={f.link}>
          Create one
        </Link>
      </p>
    </>
  )
}
