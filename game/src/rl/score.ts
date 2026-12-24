import type { Trait } from './traits.ts'

export interface Outcome {
  /** Which of the encounter's two ways the player used, or null if they walked past. */
  wayUsed: Trait | null
  finished: boolean
  /** Time spent, not counting time with the tab hidden. */
  activeSeconds: number
  typicalSeconds: number
  /** Answer to "Did you like that?". Recorded only; the RL never sees it. */
  liked?: boolean
}

/** How engaged the player was, from 0 (walked past) to 1. This is what the RL tries to raise. */
export function engagementScore({ wayUsed, finished, activeSeconds, typicalSeconds }: Outcome): number {
  if (!wayUsed) return 0
  // A normal time earns half the time credit, twice the normal time earns all of it.
  const ratio = activeSeconds / (2 * typicalSeconds)
  const time = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0
  return 0.5 + (finished ? 0.3 : 0) + 0.2 * time
}
