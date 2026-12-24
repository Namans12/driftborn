import { expect, test } from 'vitest'
import { answers, averageFor, compare, leftOutBecause, median, noticedAfter, realTimes } from '../src/play/analysis.ts'
import type { SavedSession } from '../src/play/save.ts'
import { engagementGain } from '../src/rl/results.ts'
import { botSession } from './helpers.ts'

const many = (n: number, options?: Parameters<typeof botSession>[1]) =>
  Array.from({ length: n }, (_, i) => botSession(i + 1, options))

test('only finished Natural sessions under current rules, with the panel closed, count', () => {
  const s = botSession(1)
  const { rules: _, ...early } = s
  expect(leftOutBecause(s)).toBeNull()
  expect(leftOutBecause(early)).toMatch(/rules/i)
  expect(leftOutBecause({ ...s, panelSeen: true })).toMatch(/panel/i)
  expect(leftOutBecause({ ...s, rules: 0 })).toMatch(/rules/i)
  expect(leftOutBecause(botSession(1, { mode: 'switch' }))).toMatch(/switch/i)
  expect(leftOutBecause({ ...s, session: { ...s.session, records: s.session.records.slice(0, 23) } })).toMatch(/finished/i)
})

test('gives no verdict before 15 sessions and no range before 5', () => {
  expect(compare([], 'random')).toMatchObject({ average: null, range: null, verdict: 'too early' })
  expect(compare(many(4), 'random')).toMatchObject({ range: null, verdict: 'too early' })
  expect(compare(many(14), 'random').range).not.toBeNull()
  expect(compare(many(14), 'random').verdict).toBe('too early')
})

test('says better, worse or no clear difference to match the range', () => {
  const likesRestore = compare(many(40), 'fixed')
  expect(likesRestore.verdict).toBe('better')
  expect(likesRestore.range!.low).toBeGreaterThan(0)
  expect(compare(many(40, { likes: null }), 'random').verdict).toBe('no clear difference')
  // The same sessions with RL and fixed-menu labels swapped must read the other way round.
  const swapped = many(40).map((s): SavedSession => ({
    ...s,
    session: {
      ...s.session,
      records: s.session.records.map((r) => ({ ...r, source: r.source === 'rl' ? 'fixed' : r.source === 'fixed' ? 'rl' : r.source })),
    },
  }))
  expect(compare(swapped, 'fixed').verdict).toBe('worse')
})

test('the averages shown for a session add up to its gain', () => {
  const s = botSession(3)
  expect(averageFor(s, 'rl')! - averageFor(s, 'random')!).toBeCloseTo(engagementGain(s.session.records, 'random')!, 12)
})

test('reports when a switch was noticed', () => {
  const noticed = many(30, { mode: 'switch', likes: 'fight', then: 'restore' }).map(noticedAfter)
  expect(noticed.filter((n) => n !== null).length).toBeGreaterThan(20)
  expect(noticed.every((n) => n === null || (n >= 1 && n <= 12))).toBe(true)
})

test('compares the score with what players said', () => {
  const sessions = [...many(5), botSession(99, { mode: 'switch' })]
  const all = answers(sessions, false)
  expect(all.yes.count + all.no.count).toBe(5 * 24)
  expect(all.yes.average!).toBeGreaterThan(all.no.average!)
  const engaged = answers(sessions, true)
  expect(engaged.no.count).toBeLessThan(all.no.count)
  expect(engaged.no.average!).toBeGreaterThanOrEqual(0.5)
  expect(answers([], false)).toEqual({ yes: { count: 0, average: null }, no: { count: 0, average: null } })
})

test('real times cover each action, and are empty without play', () => {
  expect(realTimes([]).map((t) => [t.count, t.median])).toEqual([[0, null], [0, null], [0, null], [0, null]])
  const total = realTimes(many(5)).reduce((sum, t) => sum + t.count, 0)
  expect(total).toBe(many(5).flatMap((s) => s.session.records).filter((r) => r.outcome.finished).length)
})

test('median handles odd, even and empty lists', () => {
  expect([median([3, 1, 2]), median([4, 1, 2, 3]), median([])]).toEqual([2, 2.5, null])
})
