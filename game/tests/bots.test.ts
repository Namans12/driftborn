import { expect, test } from 'vitest'
import { runChecks } from '../bots/checks.ts'

test('the RL passes all four bot checks', () => {
  const { checks } = runChecks(500, 11)
  expect(checks).toHaveLength(4)
  expect(checks.filter((c) => !c.pass)).toEqual([])
}, 60_000)

test('the same seed gives the same report', () => {
  expect(runChecks(50, 3)).toEqual(runChecks(50, 3))
}, 60_000)
