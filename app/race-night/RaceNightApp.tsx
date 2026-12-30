'use client'

import { useCallback, useEffect, useState } from 'react'
import { isFinished, isReady, nextHeat } from '../lib/raceNight/night'
import type { Night } from '../lib/raceNight/types'
import s from './app.module.css'
import BracketView from './BracketView'
import Draw from './Draw'
import { useOfflineCopy, useTapGuard, useWakeLock } from './hooks'
import PickEvent from './PickEvent'
import PointsView from './PointsView'
import Register from './Register'
import RunHeat, { stageOf } from './RunHeat'
import { cachedRoster, cacheRoster, currentNight, loadNight, saveNight, setCurrentNight, type StoredNight } from './storage'
import SyncBar from './SyncBar'
import { displayName, lookup } from './ui'
import { unsavedHeats, useRaceNight, type UpdateOptions } from './useRaceNight'

export type Update = (change: (night: Night) => Night, options?: UpdateOptions) => Night | null

const MESSAGE_MS = 3000

export default function RaceNightApp() {
  // What's saved on the phone can't be known on the server, so nothing is drawn until it's read.
  const [ready, setReady] = useState(false)
  const [stored, setStored] = useState<StoredNight | null>(null)
  useOfflineCopy()

  useEffect(() => {
    const id = currentNight()
    setStored(id ? loadNight(id) : null)
    setReady(true)
    // Asks the browser not to clear results when the phone runs low on space.
    void navigator.storage?.persist?.().catch(() => false)
  }, [])

  const open = (next: StoredNight) => {
    saveNight(next)
    setCurrentNight(next.night.id)
    setStored(next)
  }
  const close = () => {
    setCurrentNight(null)
    setStored(null)
  }

  return (
    // The offline worker looks for this attribute to tell the app from the sign-in screen.
    <div className={s.app} data-race-night="app">
      {!ready ? (
        <p className={s.loading}>Loading…</p>
      ) : stored ? (
        <NightScreen key={stored.night.id} initial={stored} onClose={close} />
      ) : (
        <PickEvent onOpen={open} />
      )}
    </div>
  )
}

/** Past riders. If the night was opened before the list had loaded, it's fetched here. */
function useRoster() {
  const [data, setData] = useState(cachedRoster)
  const missing = data === null
  useEffect(() => {
    if (!missing) return
    let gone = false
    const load = async () => {
      try {
        const body = await (await fetch('/api/race-night/bootstrap', { signal: AbortSignal.timeout(15_000) })).json()
        if (gone || !body.ok) return
        cacheRoster(body)
        setData(body)
      } catch {
        // No signal. Riders can still be added by name, and it tries again when there is.
      }
    }
    void load()
    window.addEventListener('online', load)
    return () => {
      gone = true
      window.removeEventListener('online', load)
    }
  }, [missing])
  return data?.players ?? []
}

type Tab = 'race' | 'bracket' | 'points'
const TABS: { id: Tab; label: string }[] = [
  { id: 'race', label: 'Race' },
  { id: 'bracket', label: 'Bracket' },
  { id: 'points', label: 'Points' },
]

function NightScreen({ initial, onClose }: { initial: StoredNight; onClose: () => void }) {
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null)
  const say = useCallback((text: string) => setMessage({ text, id: Date.now() }), [])
  const race = useRaceNight(initial, say)
  const { night } = race.stored
  const { update } = race
  const [tab, setTab] = useState<Tab>('race')
  const [pickedHeat, setPickedHeat] = useState<string | null>(null)

  useWakeLock(night.phase === 'racing')

  // Old news by the time the next phase starts.
  useEffect(() => setMessage(null), [night.phase])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [message])

  const roster = useRoster()

  const racing = night.phase === 'racing'
  // Reopening an earlier heat can take away a rider the picked one needs.
  const picked = night.heats.find((h) => h.id === pickedHeat && isReady(night, h))
  const running = night.heats.find((h) => h.run && !h.result)
  const heat = running ?? picked ?? nextHeat(night)
  // While riders are on the course, the lap buttons get the whole screen.
  const focused = tab === 'race' && Boolean(running)
  const title = night.event?.name ?? 'Practice night'

  // Undo goes back to racing with riders on the course, so there every tap has to count.
  const stage = heat && racing ? stageOf(heat) : 'none'
  const undone = stage === 'running' && Boolean(heat?.run?.laps.length)
  const guard = useTapGuard(`${night.phase}-${heat?.id}-${stage}`, !undone)

  return (
    <div className={s.screen} onClickCapture={guard}>
      <header className={s.header}>
        <h1 className={s.title}>{title}</h1>
        {!focused && (
          <button type="button" className={s.headerLink} onClick={onClose}>
            Events
          </button>
        )}
      </header>
      <SyncBar race={race} unsaved={unsavedHeats(race.stored)} />

      {night.phase === 'register' && <Register night={night} roster={roster} update={update} say={say} />}
      {night.phase === 'draw' && <Draw night={night} update={update} say={say} />}
      {racing && tab === 'race' &&
        (heat && !isFinished(night) ? (
          <RunHeat night={night} heat={heat} update={update} say={say} onPick={setPickedHeat} />
        ) : (
          <Finished night={night} onPoints={() => setTab('points')} />
        ))}
      {racing && tab === 'bracket' && (
        <BracketView
          night={night}
          update={update}
          say={say}
          onRun={(id) => {
            setPickedHeat(id)
            setTab('race')
          }}
        />
      )}
      {racing && tab === 'points' && <PointsView night={night} status={race.status} update={update} />}

      {racing && !focused && (
        <nav className={s.tabs} aria-label="Race night">
          {TABS.map(({ id, label }) => (
            <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </nav>
      )}

      <div className={s.messages} role="status">
        {message && <p key={message.id}>{message.text}</p>}
      </div>
    </div>
  )
}

function Finished({ night, onPoints }: { night: Night; onPoints: () => void }) {
  const winner = night.heats.at(-1)?.result?.winner
  const champion = winner ? lookup(night)(winner) : undefined
  return (
    <>
      <div className={s.content}>
        <div className={s.champion}>
          <p className={s.label}>Winner</p>
          <p className={s.championEmoji} aria-hidden="true">
            {champion?.emoji || '🏆'}
          </p>
          <h2>{displayName(champion)}</h2>
          <p className={s.muted}>Every heat is done. If a result is wrong, fix it in the bracket and the points follow.</p>
        </div>
      </div>
      <div className={s.dock}>
        <button type="button" className={s.primary} onClick={onPoints}>
          Check points and bonuses
        </button>
      </div>
    </>
  )
}
