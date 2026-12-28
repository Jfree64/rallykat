import { useEffect, type RefObject } from 'react'

// After a failed submit, move focus to the first invalid field so keyboard and
// screen reader users land on the problem.
export function useFocusInvalid(formRef: RefObject<HTMLFormElement | null>, state: { fieldErrors?: object }) {
  useEffect(() => {
    if (!state.fieldErrors) return
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [formRef, state])
}
