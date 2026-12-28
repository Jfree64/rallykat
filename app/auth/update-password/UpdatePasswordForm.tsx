'use client'

import Link from 'next/link'
import { useActionState, useRef } from 'react'
import AuthHeading from '../../components/Auth/AuthHeading'
import { EmailAddress } from '../../components/Auth/CheckEmail'
import { PasswordField } from '../../components/Auth/fields'
import FormMessage from '../../components/Auth/FormMessage'
import SubmitButton from '../../components/Auth/SubmitButton'
import { useFocusInvalid } from '../../components/Auth/useFocusInvalid'
import s from '../../components/Auth/auth.module.css'
import f from '../../components/Form/form.module.css'
import { updatePasswordAction } from '../actions'
import { INITIAL_AUTH_STATE, MIN_PASSWORD_LENGTH } from '../shared'

export default function UpdatePasswordForm({ email }: { email: string }) {
  const [state, formAction] = useActionState(updatePasswordAction, INITIAL_AUTH_STATE)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusInvalid(formRef, state)

  // Errors without a field (e.g. the session ran out) need a way forward.
  const showRecovery = state.status === 'error' && !state.fieldErrors

  return (
    <>
      <AuthHeading
        title="Set a new password"
        subtitle={
          email ? (
            <>
              For <EmailAddress>{email}</EmailAddress>
            </>
          ) : undefined
        }
      />
      <form ref={formRef} action={formAction} className={f.form}>
        {/* Lets password managers save the new password against the right account. */}
        {email && <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />}
        <FormMessage status={state.status} message={state.message} />
        {showRecovery && (
          <Link href="/forgot-password" className={`${f.button} ${s.block}`}>
            Request a new reset link
          </Link>
        )}
        <PasswordField
          label="New password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          error={state.fieldErrors?.password}
          autoFocus
        />
        <SubmitButton pendingLabel="Saving…">Save password</SubmitButton>
      </form>
      <p className={s.switch}>
        <Link href="/account" className={f.link}>
          Back to account
        </Link>
      </p>
    </>
  )
}
