import { expect, test } from 'vitest'
import type { Encounter } from '../src/rl/menu.ts'
import type { Outcome } from '../src/rl/score.ts'
import { nextEncounter, recordOutcome, startSession, type Session } from '../src/rl/session.ts'

const usedMain = (e: Encounter): Outcome =>
  ({ wayUsed: e.main, finished: true, activeSeconds: 20, typicalSeconds: 20 })
const walkedPast = (): Outcome =>
  ({ wayUsed: null, finished: false, activeSeconds: 2, typicalSeconds: 20 })

function play(s: Session, n: number, act: (e: Encounter) => Outcome = usedMain) {
  for (let i = 0; i < n; i++) recordOutcome(s, act(nextEncounter(s)!.encounter))
  return s
}
const start = (seed: number) => startSession({ character: 'knight', mode: 'natural', seed })

test('offers 24 encounters, then none', () => {
  const s = play(start(1), 24)
  expect(s.records.map((r) => r.index)).toEqual(Array.from({ length: 24 }, (_, i) => i))
  expect(nextEncounter(s)).toBeNull()
})

test('every four encounters hold two RL, one fixed and one random pick, never repeating back to back', () => {
  const orders = new Set<string>()
  for (let seed = 0; seed < 100; seed++) {
    const { records } = play(start(seed), 24)
    for (let b = 0; b < 24; b += 4) {
      const block = records.slice(b, b + 4).map((r) => r.source)
      expect([...block].sort()).toEqual(['fixed', 'random', 'rl', 'rl'])
      orders.add(block.join())
    }
    for (let i = 1; i < 24; i++) expect(records[i].encounterId).not.toBe(records[i - 1].encounterId)
  }
  expect(orders.size).toBe(12)
})

test('asking twice returns the same encounter', () => {
  const s = start(2)
  expect(nextEncounter(s)).toEqual(nextEncounter(s))
})

test('a session restored from JSON carries on identically', () => {
  const s = play(start(3), 7)
  const pending = nextEncounter(s)
  const restored: Session = JSON.parse(JSON.stringify(s))
  expect(nextEncounter(restored)).toEqual(pending)
  expect(play(restored, 17).records).toEqual(play(s, 17).records)
})

test('the yes/no answer is recorded but never changes learning', () => {
  const yes = play(start(4), 24, (e) => ({ ...usedMain(e), liked: true }))
  const no = play(start(4), 24, (e) => ({ ...usedMain(e), liked: false }))
  expect(yes.records.map((r) => r.belief)).toEqual(no.records.map((r) => r.belief))
  expect(no.records.every((r) => r.outcome.liked === false)).toBe(true)
})

test('walking past everything still gives a full, valid session', () => {
  const s = play(start(5), 24, walkedPast)
  expect(s.records).toHaveLength(24)
  expect(s.records.every((r) => r.score === 0 && r.belief.every(Number.isFinite))).toBe(true)
})

test('rejects impossible outcomes', () => {
  const s = start(6)
  expect(() => recordOutcome(s, walkedPast())).toThrow(/no encounter/i)
  const { encounter } = nextEncounter(s)!
  const other = (['fight', 'restore', 'explore', 'deal'] as const)
    .find((t) => t !== encounter.main && t !== encounter.second)!
  expect(() => recordOutcome(s, { ...walkedPast(), wayUsed: other })).toThrow(/does not offer/i)
  expect(s.records).toHaveLength(0)
})

test('the fixed menu rotates through the character\'s own encounters, whatever the player does', () => {
  for (const act of [usedMain, walkedPast]) {
    const seen = new Set<string>()
    for (let seed = 0; seed < 20; seed++) {
      const s = play(startSession({ character: 'healer', mode: 'natural', seed }), 24, act)
      s.records.filter((r) => r.source === 'fixed').forEach((r) => seen.add(r.encounterId))
    }
    expect([...seen].sort()).toEqual(['restore-deal', 'restore-explore', 'restore-fight'])
  }
})

test('a scene only comes back once its encounter has shown all three', () => {
  for (let seed = 0; seed < 200; seed++) {
    const { records } = play(start(seed), 24)
    const seen: Record<string, number[]> = {}
    for (const r of records) (seen[r.encounterId] ??= []).push(r.telling!)
    for (const tellings of Object.values(seen)) {
      for (let i = 0; i + 3 <= tellings.length; i++) expect(new Set(tellings.slice(i, i + 3)).size).toBe(3)
    }
  }
  const first = new Set(Array.from({ length: 60 }, (_, i) => play(start(i * 7), 1).records[0].telling))
  expect(first.size).toBe(3)
})

test('saves hold no learner, and stay small', () => {
  const s = play(start(8), 24)
  expect(Object.keys(s).sort()).toEqual(['block', 'character', 'mode', 'pending', 'records', 'rng', 'seed'])
  expect(JSON.stringify(s).length).toBeLessThan(12_000)
})
