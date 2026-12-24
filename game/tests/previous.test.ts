import { expect, test } from 'vitest'
import { belief, bestEncounter, createLearner, learn, sampleBelief, type Tuning } from '../bots/previous.ts'
import fixture from './fixtures/learner.json'
import { MENU } from '../src/rl/menu.ts'
import type { Character } from '../src/rl/traits.ts'

/** The settings experiments/make_learner_fixture.py uses. */
const PYTHON: Tuning = { startStrength: 2, ridge: 1, noise: 0.5, forget: 0.85, wayUsed: 1, wayRefused: 0 }

test('menu features match the Python fixture', () => {
  MENU.forEach((e, i) => e.features.forEach((v, j) => expect(v).toBeCloseTo(fixture.features[i][j], 12)))
})

test.each(fixture.cases)('matches the Python learner step by step: $character', ({ character, steps }) => {
  const learner = createLearner(character as Character, PYTHON)
  for (const step of steps) {
    learn(learner, MENU[step.arm].features, step.score, null, PYTHON)
    belief(learner).forEach((v, i) => expect(v).toBeCloseTo(step.belief[i], 9))
    expect(bestEncounter(sampleBelief(learner, step.z, PYTHON), MENU)).toBe(MENU[step.pick])
  }
})
