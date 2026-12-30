import type { Night } from '../lib/raceNight/types'
import type { Bootstrap } from '../api/race-night/bootstrap/route'

// localStorage because it's synchronous: by the time a tap has been drawn, it's saved.

const PREFIX = 'rk.raceNight.'
const NIGHT = `${PREFIX}night.`
const CURRENT = `${PREFIX}current`
const DEVICE = `${PREFIX}device`
const ROSTER = `${PREFIX}roster`

export interface SyncMeta {
  /** Highest version known to be online. */
  savedVersion: number
  /** Last version with something worth saving. Lap taps wait for the result. */
  wantedVersion: number
  /** Results that are online, as heat id → result, to count the ones that aren't. */
  savedHeats: Record<string, string>
  /** Set when the organizer agreed to overwrite, until that save goes through. */
  replaceHeats?: string
  takeOver?: { deviceId: string; version: number }
  hasDraft?: boolean
}

export interface StoredNight {
  night: Night
  sync: SyncMeta
}

export const newSyncMeta = (): SyncMeta => ({ savedVersion: 0, wantedVersion: 0, savedHeats: {} })

function read<T>(key: string): T | null {
  try {
    const text = localStorage.getItem(key)
    return text ? (JSON.parse(text) as T) : null
  } catch {
    return null
  }
}

/** False if the phone refused, e.g. storage is full or blocked. */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

const forget = (key: string) => {
  try {
    localStorage.removeItem(key)
  } catch {
    // Nothing to remove if storage is blocked.
  }
}

export const nightKey = (id: string) => NIGHT + id

export function loadNight(id: string): StoredNight | null {
  const stored = read<StoredNight>(nightKey(id))
  return stored?.night?.schema === 1 ? stored : null
}

export const saveNight = (stored: StoredNight) => write(nightKey(stored.night.id), stored)
export const deleteNight = (id: string) => forget(nightKey(id))

export function savedNights(): StoredNight[] {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(NIGHT))
      .flatMap((key) => loadNight(key.slice(NIGHT.length)) ?? [])
      .sort((a, b) => b.night.updatedAt - a.night.updatedAt)
  } catch {
    return []
  }
}

export const currentNight = () => read<string>(CURRENT)
export const setCurrentNight = (id: string | null) => (id ? write(CURRENT, id) : forget(CURRENT))

export const cachedRoster = () => read<Bootstrap>(ROSTER)
export const cacheRoster = (roster: Bootstrap) => write(ROSTER, roster)

// With storage blocked, a new id every time would make this phone fight with itself.
let thisDevice: string | null = null

/** Identifies this phone's browser, so two phones on one race can be told apart. */
export function deviceId(): string {
  thisDevice ??= read<string>(DEVICE)
  if (!thisDevice) {
    thisDevice = crypto.randomUUID()
    write(DEVICE, thisDevice)
  }
  return thisDevice
}
