import { cholesky, dot, inverse, multiply, type Matrix } from './linalg.ts'
import { DIMENSIONS, START_BELIEF, TRAITS, type Character, type Trait } from './traits.ts'

/**
 * What the game believes about one player: Bayesian linear regression from encounter
 * features to engagement, with older evidence fading. Mirrors ThompsonPersonaPolicy in
 * experiments/spike_core.py, plus evidence from which way the player solved the encounter.
 */
export interface Learner {
  A: Matrix
  b: number[]
}

const RIDGE = 1
const START_STRENGTH = 2
const NOISE = 0.5
const FORGET = 0.85
const WAY_USED_WEIGHT = 1

export function createLearner(character: Character): Learner {
  return {
    A: START_BELIEF[character].map((_, i, all) => all.map((_, j) => (i === j ? RIDGE + START_STRENGTH : 0))),
    b: START_BELIEF[character].map((v) => START_STRENGTH * v),
  }
}

/** Best guess of the player's preferences: one number per trait, then the offset. */
export function belief(learner: Learner): number[] {
  return multiply(inverse(learner.A), learner.b)
}

/** One plausible set of preferences, given DIMENSIONS standard normals. This is Thompson sampling. */
export function sampleBelief(learner: Learner, z: readonly number[]): number[] {
  const inv = inverse(learner.A)
  const mean = multiply(inv, learner.b)
  const spread = cholesky(inv.map((row, i) => row.map((v, j) => NOISE ** 2 * v + (i === j ? 1e-9 : 0))))
  return mean.map((m, i) => m + dot(spread[i], z))
}

export function learn(
  learner: Learner,
  features: readonly number[],
  score: number,
  wayUsed: Trait | null,
  forget: number = FORGET,
): void {
  const { A, b } = learner
  const target = 2 * score - 1
  for (let i = 0; i < DIMENSIONS; i++) {
    for (let j = 0; j < DIMENSIONS; j++) {
      A[i][j] = A[i][j] * forget + features[i] * features[j]
    }
    A[i][i] += (1 - forget) * RIDGE
    b[i] = b[i] * forget + target * features[i]
  }
  if (wayUsed) {
    const t = TRAITS.indexOf(wayUsed)
    A[t][t] += WAY_USED_WEIGHT
    b[t] += WAY_USED_WEIGHT
  }
}

export function strongestTrait(preferences: readonly number[]): Trait {
  return TRAITS.reduce((best, t, i) => (preferences[i] > preferences[TRAITS.indexOf(best)] ? t : best))
}

export function topTrait(learner: Learner): Trait {
  return strongestTrait(belief(learner))
}
