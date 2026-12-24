import type { Encounter } from '../src/rl/menu.ts'
import { normal, uniform, type Rng } from '../src/rl/rng.ts'
import type { Outcome } from '../src/rl/score.ts'
import { TRAITS, type Trait } from '../src/rl/traits.ts'

/** How much a simulated player really likes each trait. The RL never sees this. */
export type Style = Record<Trait, number>

const TYPICAL_SECONDS = 20

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** Clarity 1 is a player with an obvious favourite, 0.5 half as obvious. No favourite means indifferent. */
export function makeStyle(favourite: Trait | null, clarity: number, rng: Rng): Style {
  const like = (t: Trait) =>
    favourite === null ? 0 : clarity * (t === favourite ? 0.9 : -0.35) + 0.2 * normal(rng)
  return Object.fromEntries(TRAITS.map((t) => [t, like(t)])) as Style
}

export function playEncounter(style: Style, encounter: Encounter, rng: Rng): Outcome {
  const { main, second, features } = encounter
  const appeal = TRAITS.reduce((sum, t, i) => sum + features[i] * style[t], 0)
  if (uniform(rng) > sigmoid(0.4 + 2 * appeal)) {
    return { wayUsed: null, finished: false, activeSeconds: 2, typicalSeconds: TYPICAL_SECONDS }
  }
  const wayUsed = uniform(rng) < sigmoid(0.5 + 2.5 * (style[main] - style[second])) ? main : second
  const finished = uniform(rng) < clamp01(0.75 + 0.2 * style[wayUsed])
  const lingering = clamp01(0.5 + 0.3 * style[wayUsed] + 0.25 * normal(rng))
  return { wayUsed, finished, activeSeconds: 2 * TYPICAL_SECONDS * lingering, typicalSeconds: TYPICAL_SECONDS }
}
