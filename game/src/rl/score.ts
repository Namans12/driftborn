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

/** Time spent, from 0 to 1. A normal time is half, twice the normal time or more is 1. */
export function timeShare({ activeSeconds, typicalSeconds }: Outcome): number {
  const ratio = activeSeconds / (2 * typicalSeconds)
  return Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0
}

/** How engaged the player was, from 0 (walked past) to 1. This is what the RL tries to raise. */
export function engagementScore(outcome: Outcome): number {
  return outcome.wayUsed ? 0.5 + (outcome.finished ? 0.3 : 0) + 0.2 * timeShare(outcome) : 0
}
