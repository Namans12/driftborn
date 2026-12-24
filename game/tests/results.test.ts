import { expect, test } from 'vitest'
import { engagementGain, meanWithRange, switchNoticedAfter } from '../src/rl/results.ts'
import type { EncounterRecord, Source } from '../src/rl/session.ts'
import type { Trait } from '../src/rl/traits.ts'

const rec = (index: number, score: number, source: Source, top: Trait = 'fight') =>
  ({ index, score, source, top }) as EncounterRecord

test('gain is average RL score minus the average of the other source', () => {
  const records = [rec(0, 0.9, 'rl'), rec(1, 0.5, 'rl'), rec(2, 0.4, 'random'), rec(3, 0.8, 'fixed')]
  expect(engagementGain(records, 'random')).toBeCloseTo(0.3, 12)
  expect(engagementGain(records, 'fixed')).toBeCloseTo(-0.1, 12)
})

test('gain is null when either side is missing', () => {
  expect(engagementGain([], 'random')).toBeNull()
  expect(engagementGain([rec(0, 1, 'rl'), rec(1, 1, 'fixed')], 'random')).toBeNull()
  expect(engagementGain([rec(0, 1, 'random')], 'random')).toBeNull()
})

test('range surrounds the mean and is close to the textbook width', () => {
  const values = Array.from({ length: 400 }, (_, i) => (i % 2 ? 1 : -1))
  const r = meanWithRange(values, 1)!
  expect(r.mean).toBe(0)
  expect(r.high).toBeGreaterThan(0.08)
  expect(r.high).toBeLessThan(0.115)
  expect(r.low).toBeCloseTo(-r.high, 1)
  expect(meanWithRange([], 1)).toBeNull()
})

const tops = (after: Trait[]) =>
  [...Array<Trait>(12).fill('fight'), ...after].map((t, i) => rec(i, 1, 'rl', t))

test('a switch counts once the new style leads twice in a row', () => {
  expect(switchNoticedAfter(tops(['fight', 'restore', 'fight', 'restore', 'restore']), 'restore')).toBe(4)
  expect(switchNoticedAfter(tops(['restore', 'restore']), 'restore')).toBe(1)
})

test('a switch that never sticks is null', () => {
  expect(switchNoticedAfter(tops(['fight', 'restore', 'fight', 'restore']), 'restore')).toBeNull()
  expect(switchNoticedAfter([], 'restore')).toBeNull()
})
