import { MENU, TELLINGS } from '../rl/menu.ts'
import { SESSION_LENGTH, type EncounterRecord, type Session } from '../rl/session.ts'
import { CHARACTERS, TRAITS } from '../rl/traits.ts'
import { isRelic, type Relic } from './relic.ts'

/**
 * Raise this when a change makes new sessions incomparable with old ones, such as new score
 * weights, normal times, encounter difficulty or RL settings. Older sessions then stop counting.
 */
export const RULES = 3

export interface SavedSession {
  id: string
  startedAt: string
  /** The belief panel was opened. In natural mode that rules the session out of the comparison. */
  panelSeen: boolean
  /** Missing in the first saved sessions, which used rules 1. */
  rules?: number
  session: Session
  /** Given at the end of a session. */
  relic?: Relic
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const CURRENT = 'driftborn.current'
const FINISHED = 'driftborn.finished'

type Loose = Record<string, unknown> | null | undefined
const oneOf = (list: readonly unknown[], v: unknown) => list.includes(v)
/** One number per trait. Sessions from before rules 3 have one more. */
const isBelief = (v: unknown) =>
  Array.isArray(v) && (v.length === TRAITS.length || v.length === TRAITS.length + 1) && v.every((n) => Number.isFinite(n))

function isRecord(v: unknown, index: number): v is EncounterRecord {
  const r = v as Loose
  const o = r?.outcome as Loose
  const encounter = MENU.find((e) => e.id === r?.encounterId)
  return !!r && !!o && !!encounter && r.index === index
    && oneOf(['rl', 'fixed', 'random'], r.source)
    && (r.telling === undefined || (Number.isInteger(r.telling) && (r.telling as number) >= 0 && (r.telling as number) < TELLINGS))
    && typeof r.score === 'number' && r.score >= 0 && r.score <= 1
    && isBelief(r.belief) && oneOf(TRAITS, r.top)
    && oneOf([null, encounter.main, encounter.second], o.wayUsed)
    && typeof o.finished === 'boolean'
    && Number.isFinite(o.activeSeconds) && Number.isFinite(o.typicalSeconds)
    && oneOf([undefined, true, false], o.liked)
}

/** Checks every part that is used later, since sessions can come from a file someone sent. */
export function isSaved(v: unknown): v is SavedSession {
  const saved = v as Loose
  const s = saved?.session as Loose
  return !!saved && !!s && typeof saved.id === 'string' && saved.id !== ''
    && typeof saved.startedAt === 'string' && !Number.isNaN(Date.parse(saved.startedAt))
    && typeof saved.panelSeen === 'boolean'
    && (saved.relic === undefined || isRelic(saved.relic))
    && oneOf(CHARACTERS, s.character) && oneOf(['natural', 'switch'], s.mode)
    && Array.isArray(s.records) && s.records.length <= SESSION_LENGTH && s.records.every(isRecord)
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

export function toFile(sessions: SavedSession[]): string {
  return JSON.stringify({ app: 'driftborn', sessions })
}

export interface Imported {
  added: number
  /** Already in this browser. */
  known: number
  /** Unfinished or damaged. */
  rejected: number
  /** False if the browser refused to store them. */
  saved: boolean
}

/** Adds the finished sessions in an exported file to this browser. Null if it is not such a file. */
export function importFile(store: Store, text: string): Imported | null {
  let list: unknown
  try {
    const file = JSON.parse(text) as Loose
    if (file?.app !== 'driftborn') return null
    list = file.sessions
  } catch {
    return null
  }
  if (!Array.isArray(list)) return null

  const all = loadFinished(store)
  const ids = new Set(all.map((s) => s.id))
  const result: Imported = { added: 0, known: 0, rejected: 0, saved: true }
  for (const item of list) {
    if (!isSaved(item) || item.session.records.length < SESSION_LENGTH) result.rejected += 1
    else if (ids.has(item.id)) result.known += 1
    else {
      ids.add(item.id)
      all.push(item)
      result.added += 1
    }
  }
  if (result.added) result.saved = write(store, FINISHED, all)
  return result
}
