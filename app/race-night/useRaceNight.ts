'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Failure, SyncDone } from '../lib/raceNight/server/store'
import { RaceError, type Night } from '../lib/raceNight/types'
import { deviceId, loadNight, newSyncMeta, nightKey, saveNight, type StoredNight, type SyncMeta } from './storage'

export type SyncStatus =
  | { kind: 'practice' }
  | { kind: 'saved' }
  | { kind: 'saving' }
  /** No connection. Tries again by itself. */
  | { kind: 'waiting' }
  /** The server said no, or something is broken. Also retried, but worth a look. */
  | { kind: 'failed'; message: string; signedOut: boolean }
  /** Needs a decision before anything else is saved. */
  | { kind: 'blocked'; problem: Failure }

const REQUEST_MS = 20_000
const FIRST_RETRY_MS = 2_000
const MAX_RETRY_MS = 60_000
/** Groups quick changes such as registering several riders. */
const SETTLE_MS = 600

const resultOf = (heat: Night['heats'][number]) =>
  heat.result ? `${heat.result.winner}/${heat.result.second}/${heat.result.confirmedAt}` : ''

export const resultsOf = (night: Night) =>
  Object.fromEntries(night.heats.filter((h) => h.result).map((h) => [h.id, resultOf(h)]))

/** Decided heats that aren't online yet. */
export const unsavedHeats = ({ night, sync }: StoredNight) =>
  night.heats.filter((h) => h.result && sync.savedHeats[h.id] !== resultOf(h)).length

export interface UpdateOptions {
  /** Keep it on the phone for now: lap taps go online with the result. */
  quiet?: boolean
}

/**
 * One race night: every change is written to the phone first, then sent to the
 * server in the background until it gets through. The whole night is sent each
 * time, so nothing depends on the order requests arrive in.
 */
export function useRaceNight(initial: StoredNight, onMessage: (text: string) => void) {
  const [stored, setStored] = useState(initial)
  const latest = useRef(initial)
  const practice = initial.night.event === null
  const [status, setStatus] = useState<SyncStatus>(practice ? { kind: 'practice' } : { kind: 'saved' })
  const [phoneFull, setPhoneFull] = useState(false)

  const busy = useRef(false)
  const blocked = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const retryMs = useRef(FIRST_RETRY_MS)
  const flush = useRef<() => Promise<void>>(async () => {})

  const store = useCallback((next: StoredNight) => {
    latest.current = next
    setPhoneFull(!saveNight(next))
    setStored(next)
  }, [])

  const schedule = useCallback((ms: number) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush.current(), ms)
  }, [])

  const patchSync = useCallback(
    (change: Partial<SyncMeta>) => store({ ...latest.current, sync: { ...latest.current.sync, ...change } }),
    [store],
  )

  useEffect(() => {
    let gone = false

    flush.current = async () => {
      const { night, sync } = latest.current
      if (practice || busy.current || blocked.current || gone) return
      if (sync.savedVersion >= sync.wantedVersion) return setStatus({ kind: 'saved' })
      busy.current = true
      setStatus({ kind: 'saving' })

      const retry = (next: SyncStatus) => {
        setStatus(next)
        schedule(retryMs.current)
        retryMs.current = Math.min(retryMs.current * 2, MAX_RETRY_MS)
      }

      try {
        let response: Response
        try {
          response = await fetch('/api/race-night/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              deviceId: deviceId(),
              night,
              replaceHeats: sync.replaceHeats,
              takeOver: sync.takeOver,
            }),
            signal: AbortSignal.timeout(REQUEST_MS),
          })
        } catch {
          if (!gone) retry({ kind: 'waiting' })
          return
        }
        const body = (await response.json().catch(() => null)) as SyncDone | (Omit<Failure, 'code'> & { code: string }) | null
        if (gone) return

        if (body?.ok) {
          retryMs.current = FIRST_RETRY_MS
          patchSync({
            savedVersion: night.version,
            savedHeats: resultsOf(night),
            // Registration is saved before there are heats, so the agreement hasn't been used yet.
            replaceHeats: body.heatsWritten ? undefined : sync.replaceHeats,
            takeOver: undefined,
            hasDraft: body.hasDraft,
          })
          // Something may have changed while that was on its way.
          if (latest.current.sync.wantedVersion > night.version) schedule(0)
          else setStatus({ kind: 'saved' })
        } else if (body && (body.code === 'other-device' || body.code === 'foreign-heats')) {
          blocked.current = true
          setStatus({ kind: 'blocked', problem: body as Failure })
        } else {
          retry({
            kind: 'failed',
            message: body?.message ?? `The server answered with an error (${response.status}).`,
            signedOut: response.status === 401,
          })
        }
      } finally {
        busy.current = false
      }
    }

    const now = () => {
      retryMs.current = FIRST_RETRY_MS
      schedule(0)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') now()
    }
    // Another tab on this phone changed the same night.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== nightKey(initial.night.id) || !event.newValue) return
      const other = loadNight(initial.night.id)
      if (!other) return
      latest.current = other
      setStored(other)
    }

    schedule(0)
    window.addEventListener('online', now)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      gone = true
      clearTimeout(timer.current)
      window.removeEventListener('online', now)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [initial, patchSync, practice, schedule])

  /** Applies a change. Returns the new night, or null if it wasn't allowed. */
  const update = useCallback(
    (change: (night: Night) => Night, { quiet = false }: UpdateOptions = {}): Night | null => {
      const { night, sync } = latest.current
      let next: Night
      try {
        next = change(night)
      } catch (error) {
        if (!(error instanceof RaceError)) throw error
        onMessage(error.message)
        return null
      }
      if (next === night) return night
      next = { ...next, version: night.version + 1, updatedAt: Date.now() }
      store({ night: next, sync: quiet ? sync : { ...sync, wantedVersion: next.version } })
      if (!quiet && !practice) schedule(SETTLE_MS)
      return next
    },
    [onMessage, practice, schedule, store],
  )

  const unblock = useCallback(() => {
    blocked.current = false
    retryMs.current = FIRST_RETRY_MS
    schedule(0)
  }, [schedule])

  /** Keep this phone's results and overwrite exactly what the problem described. */
  const keepMine = useCallback(
    (problem: Failure) => {
      const { night } = latest.current
      // Past the online copy's version, so later saves are clearly newer.
      const version = Math.max(night.version, problem.online?.version ?? 0) + 1
      store({
        night: { ...night, version, updatedAt: Date.now() },
        sync: {
          ...latest.current.sync,
          wantedVersion: version,
          ...(problem.heats ? { replaceHeats: problem.heats.fingerprint } : {}),
          ...(problem.online
            ? { takeOver: { deviceId: problem.online.deviceId, version: problem.online.version } }
            : {}),
        },
      })
      unblock()
    },
    [store, unblock],
  )

  /** Drop this phone's copy and carry on from the one online. */
  const takeOnline = useCallback(
    (problem: Failure) => {
      if (!problem.online?.night) return
      store(adoptOnline(problem.online.night, problem.online))
      unblock()
    },
    [store, unblock],
  )

  const retryNow = useCallback(() => {
    retryMs.current = FIRST_RETRY_MS
    schedule(0)
  }, [schedule])

  // A change waits a moment before it's sent. Never call that "saved".
  const unsent = stored.sync.savedVersion < stored.sync.wantedVersion
  const shown: SyncStatus = status.kind === 'saved' && unsent ? { kind: 'saving' } : status

  return { stored, status: shown, phoneFull, update, keepMine, takeOnline, retryNow }
}

/** Continues someone's online copy on this phone, taking over from theirs. */
export function adoptOnline(night: Night, online: { deviceId: string; version: number }): StoredNight {
  const version = online.version + 1
  return {
    night: { ...night, version, updatedAt: Date.now() },
    sync: {
      ...newSyncMeta(),
      savedVersion: online.version,
      wantedVersion: version,
      savedHeats: resultsOf(night),
      takeOver: { deviceId: online.deviceId, version: online.version },
    },
  }
}
