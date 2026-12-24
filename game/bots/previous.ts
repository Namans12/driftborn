import { cholesky, dot, inverse, multiply, type Matrix } from './linalg.ts'
import type { Encounter } from '../src/rl/menu.ts'
import { TRAITS, type Character, type Trait } from '../src/rl/traits.ts'

/** One number per trait, then a constant offset. */
const DIMENSIONS = TRAITS.length + 1
const START_BELIEF: Record<Character, readonly number[]> = {
  knight: [0.9, -0.2, 0, 0, 0],
  healer: [-0.4, 0.9, 0.2, 0.1, 0],
}

/**
 * The RL the game used before, kept to compare against: Bayesian linear regression from encounter
 * features to engagement, with older evidence fading. Mirrors ThompsonPersonaPolicy in
 * experiments/spike_core.py, plus evidence from which way the player solved the encounter.
 */
export interface Learner {
  A: Matrix
  b: number[]
}

export interface Tuning {
  /** How firmly the chosen character is believed at the start. */
  startStrength: number
  /** Pull toward "no preference". */
  ridge: number
  /** How adventurous the picks are. 0 always takes the current best guess. */
  noise: number
  /** How much of the older evidence survives each encounter. 1 never forgets. */
  forget: number
  /** How much the way a player solved an encounter counts, next to their engagement. */
  wayUsed: number
  /** How much passing over the other way counts against it. */
  wayRefused: number
}

export const TUNING: Tuning = { startStrength: 0.4, ridge: 1.7, noise: 0.1, forget: 0.85, wayUsed: 0, wayRefused: 0.85 }

export function createLearner(character: Character, { ridge, startStrength }: Tuning = TUNING): Learner {
  return {
    A: START_BELIEF[character].map((_, i, all) => all.map((_, j) => (i === j ? ridge + startStrength : 0))),
    b: START_BELIEF[character].map((v) => startStrength * v),
  }
}

/** Best guess of the player's preferences: one number per trait, then the offset. */
export function belief(learner: Learner): number[] {
  return multiply(inverse(learner.A), learner.b)
}

/** One plausible set of preferences, given DIMENSIONS standard normals. This is Thompson sampling. */
export function sampleBelief(learner: Learner, z: readonly number[], { noise }: Tuning = TUNING): number[] {
  const inv = inverse(learner.A)
  const mean = multiply(inv, learner.b)
  const spread = cholesky(inv.map((row, i) => row.map((v, j) => noise ** 2 * v + (i === j ? 1e-9 : 0))))
  return mean.map((m, i) => m + dot(spread[i], z))
}

export function learn(
  learner: Learner,
  features: readonly number[],
  score: number,
  /** The way the player solved it and the one they passed over, or null if they walked past. */
  ways: { used: Trait; refused: Trait } | null,
  tuning: Tuning = TUNING,
): void {
  const { A, b } = learner
  const { forget, ridge } = tuning
  const target = 2 * score - 1
  for (let i = 0; i < DIMENSIONS; i++) {
    for (let j = 0; j < DIMENSIONS; j++) {
      A[i][j] = A[i][j] * forget + features[i] * features[j]
    }
    A[i][i] += (1 - forget) * ridge
    b[i] = b[i] * forget + target * features[i]
  }
  if (ways) {
    const used = TRAITS.indexOf(ways.used)
    A[used][used] += tuning.wayUsed
    b[used] += tuning.wayUsed
    const refused = TRAITS.indexOf(ways.refused)
    A[refused][refused] += tuning.wayRefused
    b[refused] -= tuning.wayRefused
  }
}

/** The candidate a player with these preferences should like most. Ties go to the first. */
export function bestEncounter(preferences: readonly number[], candidates: readonly Encounter[]): Encounter {
  let best = candidates[0]
  for (const e of candidates) {
    if (dot(e.features, preferences) > dot(best.features, preferences)) best = e
  }
  return best
}
