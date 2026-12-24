import { describe, expect, test } from 'vitest'
import {
  NO_INPUT, PROP, REACH, ROAD_Y, WIDTH, canChoose, createClearing, distance, mood, outcomeOf, step, warmth,
  type Clearing, type Input, type Point,
} from '../src/play/clearing.ts'
import { SCENES, waysOf } from '../src/play/content.ts'
import { MENU } from '../src/rl/menu.ts'
import { engagementScore } from '../src/rl/score.ts'
import { TRAITS, type Trait } from '../src/rl/traits.ts'

const DT = 1 / 60
const toward = (c: Clearing, p: Point): Input => ({
  ...NO_INPUT,
  moveX: Math.abs(p.x - c.player.x) < 2 ? 0 : Math.sign(p.x - c.player.x),
  moveY: Math.abs(p.y - c.player.y) < 2 ? 0 : Math.sign(p.y - c.player.y),
})

function until(c: Clearing, done: () => boolean, input: () => Input, limit = 90) {
  for (let t = 0; !done(); t += DT) {
    if (t > limit) throw new Error(`Stuck: ${JSON.stringify(c.activity)}`)
    step(c, input(), DT)
  }
}

function startWay(id: string, trait: Trait, seed = 1): Clearing {
  const encounter = MENU.find((e) => e.id === id)!
  const c = createClearing(encounter, seed)
  until(c, () => canChoose(c), () => toward(c, PROP))
  step(c, { ...NO_INPUT, choose: waysOf(encounter).findIndex((w) => w.trait === trait) as 0 | 1 }, DT)
  expect(c.activity?.trait).toBe(trait)
  return c
}

/** Plays each action the way a reasonable person would. */
function autopilot(c: Clearing): Input {
  const a = c.activity!
  switch (a.trait) {
    case 'fight': return { ...NO_INPUT, act: true }
    case 'restore': return { ...NO_INPUT, acting: mood(a.clock) === 'calm' }
    case 'explore': return toward(c, a.hidden.find((h) => !h.found)!)
    case 'deal': return { ...NO_INPUT, answer: 1 }
  }
}
const leave = (c: Clearing) => until(c, () => c.left, () => ({ ...NO_INPUT, moveX: 1 }))

describe('content', () => {
  test('every encounter has a scene with exactly its two ways', () => {
    expect(Object.keys(SCENES).sort()).toEqual(MENU.map((e) => e.id).sort())
    for (const e of MENU) expect(Object.keys(SCENES[e.id].ways).sort()).toEqual([e.main, e.second].sort())
  })

  test('E and F are balanced between traits, and between main and second ways', () => {
    for (const t of TRAITS) expect(MENU.filter((e) => waysOf(e)[0].trait === t)).toHaveLength(3)
    expect(MENU.filter((e) => waysOf(e)[0].trait === e.main)).toHaveLength(6)
  })
})

describe('every way of every encounter can be finished', () => {
  test.each(MENU.flatMap((e) => [e.main, e.second].map((t) => [e.id, t] as const)))('%s by %s', (id, trait) => {
    for (let seed = 0; seed < 10; seed++) {
      const c = startWay(id, trait, seed)
      until(c, () => c.ended !== null, () => autopilot(c))
      expect(c.ended).toBe('finished')
      leave(c)
      expect(outcomeOf(c)).toMatchObject({ wayUsed: trait, finished: true })
      expect(engagementScore(outcomeOf(c))).toBeGreaterThan(0.8)
    }
  })
})

test('walking along the road passes every encounter without starting it', () => {
  for (const e of MENU) {
    const c = createClearing(e, 1)
    leave(c)
    expect(engagementScore(outcomeOf(c))).toBe(0)
  }
})

test('the road is out of reach of the encounter', () => {
  expect(distance({ x: PROP.x, y: ROAD_Y }, PROP)).toBeGreaterThan(REACH)
})

test('leaving partway counts as engaged but not finished', () => {
  const c = startWay('restore-fight', 'restore')
  leave(c)
  expect(outcomeOf(c)).toMatchObject({ wayUsed: 'restore', finished: false })
})

test('a player who never fights back loses, and can still walk on', () => {
  const c = startWay('fight-deal', 'fight')
  until(c, () => c.ended !== null, () => NO_INPUT)
  expect(c.ended).toBe('lost')
  expect(c.player.x).toBeLessThan(WIDTH - 10)
  leave(c)
  expect(outcomeOf(c)).toMatchObject({ wayUsed: 'fight', finished: false })
})

test('holding through a flare costs progress', () => {
  const held = startWay('restore-deal', 'restore')
  const careful = startWay('restore-deal', 'restore')
  for (let i = 0; i < 3.2 / DT; i++) {
    step(held, { ...NO_INPUT, acting: true }, DT)
    step(careful, autopilot(careful), DT)
  }
  const progress = (c: Clearing) => (c.activity as { progress: number }).progress
  expect(progress(held)).toBeLessThan(progress(careful))
})

test('a talk can be pushed, but walking away ends it', () => {
  const results = new Set<string>()
  for (let seed = 0; seed < 40; seed++) {
    const c = startWay('deal-fight', 'deal', seed)
    until(c, () => c.ended !== null, () => ({ ...NO_INPUT, answer: 2 }))
    results.add(c.ended!)
  }
  expect([...results].sort()).toEqual(['finished', 'lost'])
  const c = startWay('deal-fight', 'deal')
  step(c, { ...NO_INPUT, answer: 3 }, DT)
  expect(c.ended).toBe('lost')
})

test('hidden things are spread out, reachable and away from the exit', () => {
  for (let seed = 0; seed < 200; seed++) {
    const c = startWay('explore-deal', 'explore', seed)
    expect(warmth(c)).not.toBeNull()
    const { hidden } = c.activity as { hidden: Point[] }
    for (const h of hidden) {
      expect(h.x > 10 && h.x < WIDTH - 60 && h.y > 40 && h.y < 256).toBe(true)
    }
  }
})

test('a long pause adds at most a tenth of a second', () => {
  const c = startWay('restore-fight', 'restore')
  const before = c.activeSeconds
  step(c, NO_INPUT, 600)
  expect(c.activeSeconds - before).toBeCloseTo(0.1, 9)
})

test('time after an encounter ends is not counted', () => {
  const c = startWay('deal-restore', 'deal')
  step(c, { ...NO_INPUT, answer: 1 }, DT)
  const { activeSeconds } = c
  leave(c)
  expect(c.activeSeconds).toBe(activeSeconds)
})
