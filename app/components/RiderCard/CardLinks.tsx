'use client'

import Link from 'next/link'
import a from '../../account/page.module.css'
import { useIsOwner } from '../RiderProfile/useIsOwner'

export default function CardLinks({ profileId, username }: { profileId: string; username: string }) {
  const isOwner = useIsOwner(profileId)
  return (
    <div className={a.accountActions}>
      {isOwner && (
        <Link className={a.accountAction} href="/account" prefetch={false}>
          Edit profile
        </Link>
      )}
      <Link className={a.accountAction} href={`/u/${username}`}>
        View profile
      </Link>
    </div>
  )
}
