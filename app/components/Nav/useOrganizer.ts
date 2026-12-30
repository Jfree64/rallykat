'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

/** Whether the visitor is an organizer. Only the server has the list, and it's only asked about signed-in visitors. */
export function useOrganizer(isSignedIn: boolean): boolean {
  const pathname = usePathname()
  // Null until the server has answered.
  const [answer, setAnswer] = useState<boolean | null>(null)

  useEffect(() => {
    if (!isSignedIn) setAnswer(null)
  }, [isSignedIn])

  // A request that fails, say on a bad signal, is tried again on the next page.
  useEffect(() => {
    if (!isSignedIn || answer !== null) return
    const controller = new AbortController()
    fetch('/api/organizer', { cache: 'no-store', signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then(
        (data) => {
          if (data && !controller.signal.aborted) setAnswer(data.organizer === true)
        },
        () => {},
      )
    return () => controller.abort()
  }, [isSignedIn, answer, pathname])

  return isSignedIn && answer === true
}
