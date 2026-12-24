import { expect, test } from 'vitest'
import { engagementScore, type Outcome } from '../src/rl/score.ts'

const base: Outcome = { wayUsed: 'fight', finished: true, activeSeconds: 20, typicalSeconds: 20 }

test('walking past scores 0, however long the player stood there', () => {
  expect(engagementScore({ ...base, wayUsed: null, finished: false, activeSeconds: 500 })).toBe(0)
})

test('finishing in a normal time scores 0.9', () => {
  expect(engagementScore(base)).toBeCloseTo(0.9, 12)
})

test('leaving partway loses the finishing credit', () => {
  expect(engagementScore({ ...base, finished: false, activeSeconds: 10 })).toBeCloseTo(0.55, 12)
})

test('lingering is capped', () => {
  expect(engagementScore({ ...base, activeSeconds: 1e9 })).toBeCloseTo(1, 12)
})

test.each([
  [-5, 20], [0, 0], [10, 0], [NaN, 20], [20, NaN], [Infinity, 20], [20, -1],
])('bad times stay in range: %s of %s', (activeSeconds, typicalSeconds) => {
  const s = engagementScore({ ...base, activeSeconds, typicalSeconds })
  expect(s).toBeGreaterThanOrEqual(0.8)
  expect(s).toBeLessThanOrEqual(1)
})
