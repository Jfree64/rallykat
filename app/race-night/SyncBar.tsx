'use client'

import { useState } from 'react'
import type { Night } from '../lib/raceNight/types'
import s from './app.module.css'
import { Sheet } from './ui'
import type { SyncStatus, useRaceNight } from './useRaceNight'

type Race = ReturnType<typeof useRaceNight>

const progress = (night: Night) =>
  night.phase === 'racing'
    ? `${night.heats.filter((h) => h.result).length} heats decided`
    : `${night.riders.length} riders registered`

function label(status: SyncStatus, unsaved: number): string {
  const count = unsaved ? `${unsaved} result${unsaved === 1 ? '' : 's'} ` : ''
  switch (status.kind) {
    case 'practice':
      return 'Practice, not saved online'
    case 'saved':
      return 'Saved online'
    case 'saving':
      return 'Saving…'
    case 'waiting':
      return `Offline: ${count}waiting on this phone`
    case 'failed':
      return `${count || 'Changes '}not saved online`
    case 'blocked':
      return 'Not saving: needs you'
  }
}

/** Always on screen: whether results are online, and what to do when they aren't. */
export default function SyncBar({ race, unsaved }: { race: Race; unsaved: number }) {
  const [open, setOpen] = useState(false)
  const { status, stored, phoneFull, keepMine, takeOnline, retryNow } = race
  const { night, sync } = stored
  const close = () => setOpen(false)
  const problem = status.kind === 'blocked' ? status.problem : null
  const online = problem?.online

  return (
    <>
      <button
        type="button"
        className={s.syncBar}
        data-status={status.kind}
        aria-live="polite"
        onClick={() => setOpen(true)}
      >
        <span className={s.syncMark} aria-hidden="true">
          {{ practice: '○', saved: '✓', saving: '…', waiting: '↻', failed: '!', blocked: '!' }[status.kind]}
        </span>
        <span>{label(status, unsaved)}</span>
        {(status.kind === 'failed' || status.kind === 'blocked') && <span className={s.syncAction}>Fix</span>}
      </button>
      {phoneFull && (
        <p className={s.warning} role="alert">
          This phone’s storage is full or blocked, so changes would be lost on reload. Free up space, and keep this page open.
        </p>
      )}
      {sync.hasDraft && (
        <p className={s.warning}>
          This event has unpublished edits in Sanity Studio. Publishing them later would wipe tonight’s results, so discard them.
        </p>
      )}

      {open && problem?.code === 'other-device' && (
        <Sheet title="Which copy is right?" onClose={close} closeLabel="Decide later">
          <p>{problem.message}</p>
          <ul>
            <li>
              Online: {online?.night ? progress(online.night) : 'can’t be read'}, saved{' '}
              {online && new Date(online.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </li>
            <li>This phone: {progress(night)}</li>
          </ul>
          <p>Whichever you pick replaces the other, and this phone takes over the race.</p>
          {online?.night && (
            <button type="button" className={s.danger} onClick={() => { takeOnline(problem); close() }}>
              Use the online copy
            </button>
          )}
          <button type="button" className={s.danger} onClick={() => { keepMine(problem); close() }}>
            Use this phone’s copy
          </button>
        </Sheet>
      )}
      {open && problem?.code === 'foreign-heats' && (
        <Sheet title="This event already has heats" onClose={close} closeLabel="Decide later">
          <p>
            {problem.heats?.decided
              ? `There are ${problem.heats.decided} results online that weren’t entered here.`
              : 'There are heats online that weren’t entered here.'}{' '}
            Someone may have edited them in Sanity Studio.
          </p>
          <p>Until you choose, tonight’s results stay on this phone only.</p>
          <button type="button" className={s.danger} onClick={() => { keepMine(problem); close() }}>
            Replace them with this phone’s results
          </button>
        </Sheet>
      )}
      {open && !problem && (
        <Sheet title={label(status, unsaved)} onClose={close} closeLabel="Close">
          <p>
            {status.kind === 'practice'
              ? 'This night stays on this phone.'
              : status.kind === 'saved'
                ? 'Everything is on this phone and online.'
                : 'Everything is saved on this phone. It goes online by itself as soon as it can, so keep racing.'}
          </p>
          {status.kind === 'failed' && <p className={s.warning}>{status.message}</p>}
          {status.kind === 'failed' && status.signedOut && (
            // A new tab, so the race stays open here.
            <a className={s.primary} href="/login?next=/race-night" target="_blank" rel="noreferrer">
              Sign in again
            </a>
          )}
          {(status.kind === 'failed' || status.kind === 'waiting') && (
            <button type="button" className={s.primary} onClick={() => { retryNow(); close() }}>
              Try now
            </button>
          )}
        </Sheet>
      )}
    </>
  )
}
