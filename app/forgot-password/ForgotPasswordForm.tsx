'use client'

import Link from 'next/link'
import { useActionState, useRef, useState } from 'react'
import { requestPasswordResetAction } from '../auth/actions'
import { INITIAL_AUTH_STATE } from '../auth/shared'
import AuthHeading from '../components/Auth/AuthHeading'
import CheckEmail, { EmailAddress } from '../components/Auth/CheckEmail'
import { EmailField } from '../components/Auth/fields'
import FormMessage from '../components/Auth/FormMessage'
import SubmitButton from '../components/Auth/SubmitButton'
import { useFocusInvalid } from '../components/Auth/useFocusInvalid'
import s from '../components/Auth/auth.module.css'
import f from '../components/Form/form.module.css'

export default function ForgotPasswordForm() {
  // Remounting resets the action state ("use a different email").
  const [attempt, setAttempt] = useState(0)
  return <ForgotPasswordFlow key={attempt} onReset={() => setAttempt((n) => n + 1)} />
}

function ForgotPasswordFlow({ onReset }: { onReset: () => void }) {
  const [state, formAction] = useActionState(requestPasswordResetAction, INITIAL_AUTH_STATE)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusInvalid(formRef, state)

  if (state.status === 'success') {
    return (
      <CheckEmail
        resetHref="/forgot-password"
        onReset={onReset}
        tips={
          <>
            Not there? Check spam. Never set a password?{' '}
            <Link href="/login" className={f.link}>
              Sign in with an email link
            </Link>
            .
          </>
        }
      >
        {/* Worded so it never confirms whether an account exists. */}
        If <EmailAddress>{state.email}</EmailAddress> has an account, a reset link is on its way. It expires in an
        hour.
      </CheckEmail>
    )
  }

  return (
    <>
      <AuthHeading title="Reset password" />
      <form ref={formRef} action={formAction} className={f.form}>
        <FormMessage status={state.status} message={state.message} />
        <EmailField defaultValue={state.email} error={state.fieldErrors?.email} autoFocus />
        <SubmitButton pendingLabel="Sending…">Send reset link</SubmitButton>
      </form>
      <p className={s.switch}>
        <Link href="/login" className={f.link}>
          Back to sign in
        </Link>
      </p>
    </>
  )
}
