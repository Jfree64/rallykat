'use client'

import Link from 'next/link'
import { useActionState, useRef, useState } from 'react'
import { signUpAction } from '../auth/actions'
import { INITIAL_AUTH_STATE, MIN_PASSWORD_LENGTH } from '../auth/shared'
import AuthHeading from '../components/Auth/AuthHeading'
import CheckEmail, { EmailAddress } from '../components/Auth/CheckEmail'
import { EmailField, PasswordField } from '../components/Auth/fields'
import FormMessage from '../components/Auth/FormMessage'
import OAuthButtons from '../components/Auth/OAuthButtons'
import SubmitButton from '../components/Auth/SubmitButton'
import { useFocusInvalid } from '../components/Auth/useFocusInvalid'
import s from '../components/Auth/auth.module.css'
import f from '../components/Form/form.module.css'

interface SignupFormProps {
  next: string
  providers: string[]
}

export default function SignupForm(props: SignupFormProps) {
  // Remounting resets the action state ("use a different email").
  const [attempt, setAttempt] = useState(0)
  return <SignupFlow key={attempt} {...props} onReset={() => setAttempt((n) => n + 1)} />
}

function SignupFlow({ next, providers, onReset }: SignupFormProps & { onReset: () => void }) {
  const [state, formAction] = useActionState(signUpAction, INITIAL_AUTH_STATE)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusInvalid(formRef, state)

  const nextQuery = next === '/account' ? '' : `?next=${encodeURIComponent(next)}`

  if (state.status === 'success' || state.intent === 'resend') {
    return (
      <CheckEmail
        resetHref="/signup"
        onReset={onReset}
        tips={
          <>
            Not there? Check spam. Already have an account?{' '}
            <Link href={`/login${nextQuery}`} className={f.link}>
              Sign in
            </Link>
            .
          </>
        }
        actions={
          <form action={formAction} className={s.stack}>
            <input type="hidden" name="intent" value="resend" />
            <input type="hidden" name="email" value={state.email ?? ''} />
            <FormMessage status={state.status} message={state.message} />
            <SubmitButton variant="secondary" pendingLabel="Sending…">
              Resend email
            </SubmitButton>
          </form>
        }
      >
        Confirmation link sent to <EmailAddress>{state.email}</EmailAddress>. It expires in an hour.
      </CheckEmail>
    )
  }

  return (
    <>
      <AuthHeading
        title="Join the grid"
        subtitle="Vote on courses, track your series points, and hear about the next race first."
      />

      {providers.length > 0 && (
        <div className={s.alternatives}>
          <OAuthButtons providers={providers} next="/account" />
          <div className={f.divider}>or</div>
        </div>
      )}

      <form ref={formRef} action={formAction} className={f.form}>
        <FormMessage status={state.status} message={state.message} />
        <EmailField defaultValue={state.email} error={state.fieldErrors?.email} autoFocus={providers.length === 0} />
        <PasswordField
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          error={state.fieldErrors?.password}
        />
        <SubmitButton pendingLabel="Creating account…">Create account</SubmitButton>
      </form>

      <p className={s.switch}>
        Have an account?{' '}
        <Link href={`/login${nextQuery}`} className={f.link}>
          Sign in
        </Link>
      </p>
    </>
  )
}
