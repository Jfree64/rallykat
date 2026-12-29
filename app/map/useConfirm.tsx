'use client'

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import s from './page.module.css'

interface Question {
  message: string
  yes: string
  no: string
  answer: (ok: boolean) => void
}

type Ask = (message: string, yes: string, no: string) => Promise<boolean>

/** Like window.confirm, but printed like the rest of the page. Render the second value. */
export function useConfirm(): [Ask, ReactNode] {
  const [question, setQuestion] = useState<Question | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()

  const ask = useCallback<Ask>(
    (message, yes, no) => new Promise((answer) => setQuestion({ message, yes, no, answer })),
    [],
  )

  useEffect(() => {
    if (question) ref.current?.showModal()
  }, [question])

  const close = (ok: boolean) => {
    // Closing first puts the focus back where it was.
    ref.current?.close()
    question?.answer(ok)
    setQuestion(null)
  }

  const dialog = question && (
    <dialog
      ref={ref}
      className={s.dialog}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault() // The Escape key.
        close(false)
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close(false) // The backdrop.
      }}
    >
      <p id={id}>{question.message}</p>
      <div className={s.cells}>
        <button type="button" className={s.button} onClick={() => close(false)}>{question.no}</button>
        <button type="button" className={s.primary} onClick={() => close(true)}>{question.yes}</button>
      </div>
    </dialog>
  )

  return [ask, dialog]
}
