import { expect, test } from 'vitest'
import { belief, chooseEncounter, createLearner, learn, type Learner, type Seen } from '../src/rl/learner.ts'
import { MENU, encounterById, type Encounter } from '../src/rl/menu.ts'
import { createRng, normal, uniform } from '../src/rl/rng.ts'
import { TRAITS, type Trait } from '../src/rl/traits.ts'

const PASSED: Seen = { wayUsed: null, finished: false, time: 0 }
const used = (wayUsed: Trait, time = 0.5): Seen => ({ wayUsed, finished: true, time })
const likes = (l: Learner, t: Trait) => belief(l)[TRAITS.indexOf(t)]
/** Shows the whole menu in turn to a player who only stops for what involves one trait, and uses that way. */
function show(l: Learner, favourite: Trait, encounters: number, from = 0) {
  for (let i = from; i < from + encounters; i++) {
    const e = MENU[(i * 5) % 12]
    learn(l, e, e.main === favourite || e.second === favourite ? used(favourite) : PASSED, false)
  }
}

test('menu has 12 unique trait pairs with unit-length trait weights', () => {
  expect(MENU).toHaveLength(12)
  expect(new Set(MENU.map((e) => `${e.main}/${e.second}`)).size).toBe(12)
  for (const e of MENU) {
    expect(e.main).not.toBe(e.second)
    expect(Math.hypot(...e.features.slice(0, 4))).toBeCloseTo(1, 12)
    expect(e.features[4]).toBe(0.5)
  }
})

test('starts out believing in the chosen character', () => {
  for (const [character, trait] of [['knight', 'fight'], ['healer', 'restore']] as const) {
    const l = createLearner(character)
    expect(l.favourite).toBe(trait)
    expect(Math.max(...belief(l))).toBe(likes(l, trait))
    expect(l.guesses.reduce((sum, g) => sum + g.weight, 0)).toBeCloseTo(1, 12)
  }
})

test('the way a player solves an encounter raises that trait and lowers the other', () => {
  const e = encounterById('fight-deal')
  const [viaFight, viaDeal] = [createLearner('healer'), createLearner('healer')]
  learn(viaFight, e, used('fight'), false)
  learn(viaDeal, e, used('deal'), false)
  expect(likes(viaFight, 'fight')).toBeGreaterThan(likes(viaDeal, 'fight') + 0.1)
  expect(likes(viaDeal, 'deal')).toBeGreaterThan(likes(viaFight, 'deal') + 0.1)
})

test.each(TRAITS)('finds a player who likes %s, then follows them when they change', (first) => {
  const then = TRAITS[(TRAITS.indexOf(first) + 1) % 4]
  const l = createLearner(first === 'fight' ? 'healer' : 'knight')
  show(l, first, 12)
  expect(l.favourite).toBe(first)
  const pick = chooseEncounter(l, MENU, createRng(1))
  expect([pick.main, pick.second]).toContain(first)
  show(l, then, 10, 12)
  expect(l.favourite).toBe(then)
})

test('stops offering the same encounter to someone who walks past repeats', () => {
  const offers = (tires: boolean) => {
    const l = createLearner('knight')
    const rng = createRng(3)
    const met: Encounter[] = []
    for (let i = 0; i < 24; i++) {
      const e = chooseEncounter(l, MENU.filter((m) => m.id !== met.at(-1)?.id), rng)
      const again = met.slice(-6).some((m) => m.id === e.id)
      learn(l, e, tires && again ? PASSED : used(e.main), true)
      met.push(e)
    }
    return new Set(met.map((e) => e.id)).size
  }
  expect(offers(true)).toBeGreaterThan(offers(false))
  expect(offers(true)).toBeGreaterThanOrEqual(8)
})

test('time alone barely moves it, since it may only reflect the scene', () => {
  const [quick, slow] = [createLearner('knight'), createLearner('knight')]
  for (let i = 0; i < 12; i++) {
    learn(quick, MENU[(i * 5) % 12], used(MENU[(i * 5) % 12].main, 0.1), false)
    learn(slow, MENU[(i * 5) % 12], used(MENU[(i * 5) % 12].main, 0.9), false)
  }
  belief(quick).forEach((v, i) => expect(Math.abs(v - belief(slow)[i])).toBeLessThan(0.3))
})

test('equal choices are broken at random, so knights do not all start the same', () => {
  const first = new Set(Array.from({ length: 50 }, (_, i) => chooseEncounter(createLearner('knight'), MENU, createRng(i)).id))
  expect([...first].sort()).toEqual(['fight-deal', 'fight-explore', 'fight-restore'])
})

test('stays stable over 500 encounters, whatever the player does', () => {
  const rng = createRng(9)
  const players: ((e: Encounter, i: number) => Seen)[] = [
    () => PASSED, (e) => used(e.main, 1), (e) => used(e.second, 0), (_e, i) => (i % 2 ? PASSED : used(MENU[i % 2].main)),
    (e) => (uniform(rng) < 0.5 ? PASSED : { wayUsed: uniform(rng) < 0.5 ? e.main : e.second, finished: uniform(rng) < 0.5, time: uniform(rng) }),
  ]
  for (const act of players) {
    const l = createLearner('knight')
    for (let i = 0; i < 500; i++) {
      const e = act === players[3] ? MENU[i % 2] : chooseEncounter(l, MENU, rng)
      const seen = act(e, i)
      learn(l, e, seen.wayUsed && seen.wayUsed !== e.main && seen.wayUsed !== e.second ? used(e.main) : seen, true)
    }
    for (const v of belief(l)) expect(Math.abs(v)).toBeLessThan(10)
    expect(l.guesses.length).toBeLessThanOrEqual(15)
    expect(l.guesses.every((g) => g.covariance.every((row, i) => row[i] > 0))).toBe(true)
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
