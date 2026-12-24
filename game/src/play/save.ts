import type { Session } from '../rl/session.ts'

export interface SavedSession {
  id: string
  startedAt: string
  /** The belief panel was opened. In natural mode that rules the session out of the comparison. */
  panelSeen: boolean
  session: Session
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const CURRENT = 'driftborn.current'
const FINISHED = 'driftborn.finished'

const isSaved = (v: unknown): v is SavedSession => {
  const s = (v as SavedSession | null)?.session
  return typeof (v as SavedSession | null)?.id === 'string' && Array.isArray(s?.records) && Array.isArray(s?.learner?.A)
}

function read(store: Store, key: string): unknown {
  try {
    return JSON.parse(store.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

/** False if the browser refused to save, for example because storage is full or blocked. */
function write(store: Store, key: string, value: unknown): boolean {
  try {
    store.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function loadCurrent(store: Store): SavedSession | null {
  const saved = read(store, CURRENT)
  return isSaved(saved) ? saved : null
}

export const saveCurrent = (store: Store, saved: SavedSession) => write(store, CURRENT, saved)

export function loadFinished(store: Store): SavedSession[] {
  const list = read(store, FINISHED)
  return Array.isArray(list) ? list.filter(isSaved) : []
}

/** Moves a session to the finished list. The current copy is only cleared once that has worked. */
export function finishSession(store: Store, saved: SavedSession): boolean {
  const others = loadFinished(store).filter((s) => s.id !== saved.id)
  if (!write(store, FINISHED, [...others, saved])) return false
  store.removeItem(CURRENT)
  return true
}
