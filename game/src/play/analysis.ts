import { engagementGain, mean, meanWithRange, switchNoticedAfter, type Range } from '../rl/results.ts'
import { SESSION_LENGTH, type Source } from '../rl/session.ts'
import { CHARACTERS, CHARACTER_TRAIT, TRAITS, type Trait } from '../rl/traits.ts'
import { TYPICAL_SECONDS } from './clearing.ts'
import { RULES, type SavedSession } from './save.ts'

/** Below this many sessions the page does not give a verdict. */
export const ENOUGH_SESSIONS = 15
/** Below this many, a range would look far more certain than it is. */
export const ENOUGH_FOR_RANGE = 5

/** Why a session is left out of the comparison, or null if it counts. */
export function leftOutBecause({ session, panelSeen, rules = 1 }: SavedSession): string | null {
  if (session.mode === 'switch') return 'Switch test'
  if (session.records.length < SESSION_LENGTH) return 'Not finished'
  if (panelSeen) return 'Belief panel opened'
  if (rules !== RULES) return 'Older rules'
  return null
}

export interface Comparison {
  over: Exclude<Source, 'rl'>
  /** One value per counted session, in the order given. */
  gains: number[]
  average: number | null
  range: Range | null
  verdict: 'too early' | 'better' | 'worse' | 'no clear difference'
}

export function compare(counted: readonly SavedSession[], over: Exclude<Source, 'rl'>): Comparison {
  const gains = counted.map((s) => engagementGain(s.session.records, over)!)
  const range = gains.length >= ENOUGH_FOR_RANGE ? meanWithRange(gains, 1) : null
  const verdict = gains.length < ENOUGH_SESSIONS || !range ? 'too early'
    : range.low > 0 ? 'better' : range.high < 0 ? 'worse' : 'no clear difference'
  return { over, gains, average: gains.length ? mean(gains) : null, range, verdict }
}

export function averageFor({ session }: SavedSession, source: Source): number | null {
  const scores = session.records.filter((r) => r.source === source).map((r) => r.score)
  return scores.length ? mean(scores) : null
}

/** For a switch test: encounters until the RL noticed, or null if it never did. */
export function noticedAfter({ session }: SavedSession): number | null {
  const other = CHARACTERS.find((c) => c !== session.character)!
  return switchNoticedAfter(session.records, CHARACTER_TRAIT[other])
}

export function median(values: readonly number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const half = sorted.length >> 1
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
}

export interface Answers {
  yes: { count: number; average: number | null }
  no: { count: number; average: number | null }
}

/**
 * Average engagement for encounters players said they liked and did not like. Walking past and
 * saying no is an easy match, so the engaged-only version is the stricter check of the score.
 */
export function answers(sessions: readonly SavedSession[], engagedOnly: boolean): Answers {
  const records = sessions
    .filter((s) => s.session.mode === 'natural')
    .flatMap((s) => s.session.records)
    .filter((r) => !engagedOnly || r.outcome.wayUsed)
  const group = (liked: boolean) => {
    const scores = records.filter((r) => r.outcome.liked === liked).map((r) => r.score)
    return { count: scores.length, average: scores.length ? mean(scores) : null }
  }
  return { yes: group(true), no: group(false) }
}

/** How long finished actions really took, next to the normal time the score assumes. */
export function realTimes(sessions: readonly SavedSession[]): { trait: Trait; count: number; median: number | null; assumed: number }[] {
  const finished = sessions.flatMap((s) => s.session.records).map((r) => r.outcome).filter((o) => o.finished)
  return TRAITS.map((trait) => {
    const seconds = finished.filter((o) => o.wayUsed === trait).map((o) => o.activeSeconds)
    return { trait, count: seconds.length, median: median(seconds), assumed: TYPICAL_SECONDS[trait] }
  })
}
