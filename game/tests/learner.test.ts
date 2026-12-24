import { expect, test } from 'vitest'
import fixture from './fixtures/learner.json'
import { belief, createLearner, learn, sampleBelief, topTrait } from '../src/rl/learner.ts'
import { MENU, bestEncounter } from '../src/rl/menu.ts'
import { createRng, normal, uniform } from '../src/rl/rng.ts'
import type { Character } from '../src/rl/traits.ts'

test('menu has 12 unique trait pairs with unit-length trait weights', () => {
  expect(MENU).toHaveLength(12)
  expect(new Set(MENU.map((e) => `${e.main}/${e.second}`)).size).toBe(12)
  for (const e of MENU) {
    expect(e.main).not.toBe(e.second)
    expect(Math.hypot(...e.features.slice(0, 4))).toBeCloseTo(1, 12)
    expect(e.features[4]).toBe(0.5)
  }
})

test('menu features match the Python fixture', () => {
  MENU.forEach((e, i) => e.features.forEach((v, j) => expect(v).toBeCloseTo(fixture.features[i][j], 12)))
})

test.each(fixture.cases)('matches the Python learner step by step: $character', ({ character, steps }) => {
  const learner = createLearner(character as Character)
  for (const step of steps) {
    learn(learner, MENU[step.arm].features, step.score, null)
    belief(learner).forEach((v, i) => expect(v).toBeCloseTo(step.belief[i], 9))
    expect(bestEncounter(sampleBelief(learner, step.z), MENU)).toBe(MENU[step.pick])
  }
})

test('starts out believing in the chosen character', () => {
  expect(topTrait(createLearner('knight'))).toBe('fight')
  expect(topTrait(createLearner('healer'))).toBe('restore')
})

test('the way a player solves an encounter raises that trait', () => {
  const e = MENU.find((m) => m.main === 'fight' && m.second === 'deal')!
  const viaFight = createLearner('healer')
  const viaDeal = createLearner('healer')
  learn(viaFight, e.features, 0.9, 'fight')
  learn(viaDeal, e.features, 0.9, 'deal')
  expect(belief(viaFight)[0]).toBeGreaterThan(belief(viaDeal)[0])
  expect(belief(viaDeal)[3]).toBeGreaterThan(belief(viaFight)[3])
})

test('stays stable over 500 updates, even if every encounter is walked past', () => {
  for (const score of [0, 1]) {
    const learner = createLearner('knight')
    for (let i = 0; i < 500; i++) learn(learner, MENU[i % 2].features, score, null)
    const sample = sampleBelief(learner, [3, -3, 3, -3, 3])
    for (const v of [...belief(learner), ...sample]) expect(Math.abs(v)).toBeLessThan(20)
  }
})

test('random numbers are repeatable and look right', () => {
  const a = createRng(5)
  const b = createRng(5)
  const xs = Array.from({ length: 20000 }, () => normal(a))
  expect(xs.slice(0, 5)).toEqual(Array.from({ length: 5 }, () => normal(b)))
  const mean = xs.reduce((s, x) => s + x, 0) / xs.length
  const variance = xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length
  expect(Math.abs(mean)).toBeLessThan(0.03)
  expect(Math.abs(variance - 1)).toBeLessThan(0.05)
  for (let i = 0; i < 1000; i++) {
    const u = uniform(a)
    expect(u >= 0 && u < 1).toBe(true)
  }
})
