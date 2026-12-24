import type { Encounter } from '../src/rl/menu.ts'
import { normal, uniform, type Rng } from '../src/rl/rng.ts'
import { engagementScore, type Outcome } from '../src/rl/score.ts'
import { TRAITS, type Trait } from '../src/rl/traits.ts'

/** How much a simulated player really likes each trait. The RL never sees this. */
export type Style = Record<Trait, number>

/** How a simulated player turns liking into behaviour. */
export interface Temper {
  /** Willingness to stop for anything at all. */
  eagerness: number
  /** How strongly liking decides whether they stop. */
  pickiness: number
  /** How strongly liking decides which of the two ways they use. */
  wayPickiness: number
  /** Appeal lost for each time the same encounter came up in the last six. */
  boredom: number
  /** Appeal lost as the last four encounters fill up with this one's main trait. */
  tiring: number
  /** A way they fall back on whether they like it or not, for example because it is quick. */
  habit?: Trait
}

export const USUAL: Temper = { eagerness: 0.4, pickiness: 2, wayPickiness: 2.5, boredom: 0, tiring: 0 }

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** Clarity 1 is a player with an obvious favourite, 0.5 half as obvious. No favourite means indifferent. */
export function makeStyle(favourite: Trait | null, clarity: number, rng: Rng): Style {
  const like = (t: Trait) =>
    favourite === null ? 0 : clarity * (t === favourite ? 0.9 : -0.35) + 0.2 * normal(rng)
  return Object.fromEntries(TRAITS.map((t) => [t, like(t)])) as Style
}

const stopChance = (style: Style, e: Encounter, temper: Temper, recent: readonly Encounter[]) => {
  const appeal = TRAITS.reduce((sum, t, i) => sum + e.features[i] * style[t], 0)
  const repeats = recent.slice(-6).filter((r) => r.id === e.id).length
  const alike = recent.slice(-4).filter((r) => r.main === e.main).length / 4
  return sigmoid(temper.eagerness + temper.pickiness * appeal - temper.boredom * repeats - temper.tiring * alike)
}
const mainChance = (style: Style, e: Encounter, temper: Temper) =>
  sigmoid(0.5 + temper.wayPickiness * (style[e.main] - style[e.second])
    + (temper.habit === e.main ? 2.5 : temper.habit === e.second ? -2.5 : 0))
const finishChance = (style: Style, way: Trait) => clamp01(0.75 + 0.2 * style[way])
const lingering = (style: Style, way: Trait) => 0.5 + 0.3 * style[way]

const TYPICAL_SECONDS = 20
export const walkedPast = (): Outcome =>
  ({ wayUsed: null, finished: false, activeSeconds: 2, typicalSeconds: TYPICAL_SECONDS })
/** Time is a share of twice the normal time. */
export const stopped = (wayUsed: Trait, finished: boolean, time: number): Outcome =>
  ({ wayUsed, finished, activeSeconds: 2 * TYPICAL_SECONDS * time, typicalSeconds: TYPICAL_SECONDS })

export function playEncounter(
  style: Style, encounter: Encounter, rng: Rng, temper = USUAL, recent: readonly Encounter[] = [],
): Outcome {
  if (uniform(rng) > stopChance(style, encounter, temper, recent)) return walkedPast()
  const wayUsed = uniform(rng) < mainChance(style, encounter, temper) ? encounter.main : encounter.second
  const finished = uniform(rng) < finishChance(style, wayUsed)
  const time = clamp01(lingering(style, wayUsed) + 0.25 * normal(rng))
  return stopped(wayUsed, finished, time)
}

/** The engagement to expect on average, so settings can be compared without the luck of one play. */
export function expectedScore(style: Style, e: Encounter, temper = USUAL, recent: readonly Encounter[] = []): number {
  const scoreFor = (way: Trait) => {
    const at = (finished: boolean) =>
      engagementScore({ wayUsed: way, finished, activeSeconds: 2 * clamp01(lingering(style, way)), typicalSeconds: 1 })
    const p = finishChance(style, way)
    return p * at(true) + (1 - p) * at(false)
  }
  const p = mainChance(style, e, temper)
  return stopChance(style, e, temper, recent) * (p * scoreFor(e.main) + (1 - p) * scoreFor(e.second))
}
