'use client'

import { useEffect, useState, type InputHTMLAttributes } from 'react'
import f from '../Form/form.module.css'
import s from './auth.module.css'

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string
}

// Password input with a show/hide toggle. The toggle only appears once JS has
// loaded, so it's never a dead button.
export default function PasswordInput({ id, className, ...rest }: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  const [enhanced, setEnhanced] = useState(false)

  useEffect(() => setEnhanced(true), [])

  return (
    <div className={s.passwordField}>
      <input
        {...rest}
        id={id}
        type={visible ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={[f.input, s.passwordInput, className].filter(Boolean).join(' ')}
      />
      {enhanced && (
        <button type="button" className={s.reveal} aria-controls={id} onClick={() => setVisible((v) => !v)}>
          {visible ? 'Hide' : 'Show'}
          <span className={f.srOnly}> password</span>
        </button>
      )}
    </div>
  )
}
