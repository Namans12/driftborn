import { createRng, randomInt } from './rng.ts'
import { SWITCH_AFTER, type EncounterRecord, type Source } from './session.ts'
import type { Trait } from './traits.ts'

export const mean = (values: readonly number[]): number =>
  values.reduce((sum, v) => sum + v, 0) / values.length

/** Average engagement on the RL's picks minus another source's. Null if the session lacks either. */
export function engagementGain(records: readonly EncounterRecord[], over: Exclude<Source, 'rl'>): number | null {
  const scores = (source: Source) => records.filter((r) => r.source === source).map((r) => r.score)
  const rl = scores('rl')
  const other = scores(over)
  if (!rl.length || !other.length) return null
  return mean(rl) - mean(other)
}

export interface Range {
  mean: number
  low: number
  high: number
}

/** Mean with a 95% bootstrap range. Pass one value per session, since encounters within one are related. */
export function meanWithRange(values: readonly number[], seed: number, resamples = 2000): Range | null {
  if (!values.length) return null
  const rng = createRng(seed)
  const means = Array.from({ length: resamples }, () => {
    let sum = 0
    for (let i = 0; i < values.length; i++) sum += values[randomInt(rng, values.length)]
    return sum / values.length
  }).sort((a, b) => a - b)
  const at = (q: number) => means[Math.round(q * (resamples - 1))]
  return { mean: mean(values), low: at(0.025), high: at(0.975) }
}

/** Encounters after the switch until the new style leads twice in a row, or null if it never does. */
export function switchNoticedAfter(records: readonly EncounterRecord[], newTrait: Trait): number | null {
  const after = records.filter((r) => r.index >= SWITCH_AFTER)
  const i = after.findIndex((r, k) => r.top === newTrait && after[k + 1]?.top === newTrait)
  return i === -1 ? null : i + 1
}
