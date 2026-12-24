import { expect, describe, test } from 'vitest'
import {
  BAND, NO_INPUT, PROP, REACH, ROAD_Y, WIDTH, bruteMood, canChoose, createClearing, distance, markerAt, mood, nextOnTrail,
  outcomeOf, step, typicalSeconds, warmth, type Clearing, type Input, type Point,
} from '../src/play/clearing.ts'
import { sceneOf, waysOf } from '../src/play/content.ts'
import { SCENES } from '../src/play/scenes.ts'
import { likedTone, type Tone } from '../src/play/talk.ts'
import { MENU, TELLINGS } from '../src/rl/menu.ts'
import { engagementScore } from '../src/rl/score.ts'
import { TRAITS, type Trait } from '../src/rl/traits.ts'

const DT = 1 / 60
const STAY = { ...NO_INPUT }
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

function startWay(id: string, telling: number, trait: Trait, seed = 1): Clearing {
  const encounter = MENU.find((e) => e.id === id)!
  const c = createClearing(encounter, seed, { telling })
  until(c, () => canChoose(c), () => toward(c, PROP))
  step(c, { ...NO_INPUT, choose: waysOf(encounter, telling).findIndex((w) => w.trait === trait) as 0 | 1 }, DT)
  expect(c.activity?.trait).toBe(trait)
  return c
}
/** The first scene that plays this way. */
function startStyle(style: string, seed = 1): Clearing {
  const { e, telling, way } = EVERY_WAY.find((w) => w.way.style === style)!
  return startWay(e.id, telling, way.trait, seed)
}

const TELLING_LIST = Array.from({ length: TELLINGS }, (_, i) => i)
const EVERY_WAY = MENU.flatMap((e) => TELLING_LIST.flatMap((telling) => waysOf(e, telling).map((way) => ({ e, telling, way }))))

const say = (c: Clearing, tone: Tone): Input =>
  ({ ...NO_INPUT, answer: ((c.activity as { order: Tone[] }).order.indexOf(tone) + 1) as 1 | 2 | 3 })
const talkOf = (c: Clearing) => sceneOf(c.encounter.id, c.telling).ways.deal!.talk

/** Plays each action the way a reasonable person would. */
function autopilot(c: Clearing): Input {
  const a = c.activity!
  switch (a.style) {
    case 'pack': case 'swift': return { ...NO_INPUT, act: true }
    case 'brute': {
      const [foe] = a.foes
      // Sidestep while it winds up and charges, strike when it walks.
      if (bruteMood(a.clock) !== 'walking') return { ...NO_INPUT, moveY: c.player.y > 150 ? -1 : 1, moveX: foe.x > c.player.x ? -1 : 1 }
      return distance(foe, c.player) < 24 ? { ...NO_INPUT, act: true, moveX: foe.x > c.player.x ? -1 : 1 } : { ...NO_INPUT, act: true }
    }
    case 'rhythm': return { ...NO_INPUT, acting: mood(a.clock) === 'calm' }
    case 'rounds': return { ...toward(c, a.spots.find((s) => s.progress < 1) ?? PROP), acting: true }
    case 'timing': return { ...NO_INPUT, act: Math.abs(markerAt(a.clock + DT) - a.band) < BAND / 4 }
    case 'scattered': return toward(c, a.hidden.find((h) => !h.found)!)
    case 'trail': return toward(c, nextOnTrail(a.hidden)!)
    case 'mounds': return toward(c, a.mounds.find((m) => !m.checked)!)
    case 'talk': return say(c, likedTone(talkOf(c)))
  }
}
const leave = (c: Clearing) => until(c, () => c.left, () => ({ ...NO_INPUT, moveX: 1 }))

describe('content', () => {
  test('every encounter has three different scenes with exactly its two ways', () => {
    expect(Object.keys(SCENES).sort()).toEqual(MENU.map((e) => e.id).sort())
    for (const e of MENU) {
      expect(SCENES[e.id]).toHaveLength(TELLINGS)
      for (const scene of SCENES[e.id]) {
        expect(Object.keys(scene.ways).sort()).toEqual([e.main, e.second].sort())
        expect(!!scene.ways.fight).toBe(!!scene.foe)
      }
    }
    const all = Object.values(SCENES).flat()
    for (const part of ['title', 'intro', 'prop'] as const) expect(new Set(all.map((s) => s[part])).size).toBe(36)
  })

  test('no two deeds or labels are the same, and words fit where they are shown', () => {
    expect(new Set(EVERY_WAY.map((w) => w.way.deed)).size).toBe(72)
    for (const { way } of EVERY_WAY) expect(way.label.length).toBeLessThanOrEqual(30)
    for (const s of Object.values(SCENES).flat()) expect(s.intro.length).toBeLessThanOrEqual(62)
  })

  test('each action is played in its different ways about equally often', () => {
    const count: Record<string, number> = {}
    for (const { way } of EVERY_WAY) count[way.style] = (count[way.style] ?? 0) + 1
    expect(count.talk).toBe(18)
    expect(Object.keys(count)).toHaveLength(10)
    for (const n of Object.values(count)) expect(n).toBeGreaterThanOrEqual(5)
  })

  test('tempers are spread evenly, and every answer is worth reading', () => {
    const talks = Object.values(SCENES).flat().flatMap((s) => s.ways.deal?.talk ?? [])
    for (const temper of ['worried', 'gruff', 'playful']) expect(talks.filter((t) => t.temper === temper)).toHaveLength(6)
    for (const { exchanges } of talks) {
      for (const e of exchanges) {
        expect(new Set([e.kind, e.blunt, e.sly]).size).toBe(3)
        for (const text of Object.values(e)) expect(text.length).toBeLessThanOrEqual(60)
      }
    }
  })

  test('E and F are balanced between traits, and between main and second ways', () => {
    for (const t of TRAITS) expect(MENU.filter((e) => waysOf(e)[0].trait === t)).toHaveLength(3)
    expect(MENU.filter((e) => waysOf(e)[0].trait === e.main)).toHaveLength(6)
  })
})

describe('every way of every scene can be finished', () => {
  test.each(EVERY_WAY.map(({ e, telling, way }) => [sceneOf(e.id, telling).title, way.style, e.id, telling, way.trait] as const))(
    '%s, %s', (_title, _style, id, telling, trait) => {
      for (let seed = 0; seed < 10; seed++) {
        const c = startWay(id, telling, trait, seed)
        until(c, () => c.ended !== null, () => autopilot(c))
        expect(c.ended).toBe('finished')
        leave(c)
        expect(outcomeOf(c)).toMatchObject({ wayUsed: trait, finished: true })
        expect(engagementScore(outcomeOf(c))).toBeGreaterThan(0.8)
      }
    })
})

// Scripted play never misses and knows where things are hidden, so searching looks fastest here.
test('normal times are plausible: perfect play is quicker than normal, but not absurdly so', () => {
  const shares: Record<string, number> = {}
  for (const style of ['pack', 'brute', 'swift', 'rhythm', 'rounds', 'timing', 'scattered', 'trail', 'mounds']) {
    let share = 0
    for (let seed = 0; seed < 40; seed++) {
      const c = startStyle(style, seed)
      until(c, () => c.ended !== null, () => autopilot(c))
      share += c.activeSeconds / typicalSeconds(c.encounter, c.telling, c.activity!.trait) / 40
    }
    shares[style] = share
  }
  for (const [style, share] of Object.entries(shares)) {
    expect(share, style).toBeGreaterThan(0.28)
    expect(share, style).toBeLessThan(1)
  }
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
  const c = startWay('restore-fight', 0, 'restore')
  leave(c)
  expect(outcomeOf(c)).toMatchObject({ wayUsed: 'restore', finished: false })
})

test.each(['pack', 'brute', 'swift'])('a player who never fights back loses to %s foes, and can still walk on', (style) => {
  const c = startStyle(style)
  until(c, () => c.ended !== null, () => STAY)
  expect(c.ended).toBe('lost')
  expect(c.player.x).toBeLessThan(WIDTH - 10)
  leave(c)
  expect(outcomeOf(c)).toMatchObject({ wayUsed: 'fight', finished: false })
})

test('holding through a flare costs progress', () => {
  const held = startWay('restore-deal', 0, 'restore')
  const careful = startWay('restore-deal', 0, 'restore')
  for (let i = 0; i < 3.2 / DT; i++) {
    step(held, { ...NO_INPUT, acting: true }, DT)
    step(careful, autopilot(careful), DT)
  }
  const progress = (c: Clearing) => (c.activity as { progress: number }).progress
  expect(progress(held)).toBeLessThan(progress(careful))
})

test('talks reward reading the person', () => {
  const endings = (choose: (c: Clearing, i: number) => Input) => {
    const count = { good: 0, fair: 0, lost: 0 }
    for (const { e, telling } of EVERY_WAY.filter((w) => w.way.trait === 'deal')) {
      for (let seed = 0; seed < 30; seed++) {
        const c = startWay(e.id, telling, 'deal', seed)
        for (let i = 0; !c.ended; i++) step(c, choose(c, i + seed), DT)
        count[(c.activity as { terms: 'good' }).terms] += 1 / (18 * 30)
      }
    }
    return count
  }
  expect(endings((c) => say(c, likedTone(talkOf(c)))).good).toBeCloseTo(1)
  const hated = { kind: 'sly', blunt: 'kind', sly: 'blunt' } as const
  expect(endings((c) => say(c, hated[likedTone(talkOf(c))])).lost).toBeCloseTo(1)
  // Always pressing the same key means a random tone, since the order is shuffled.
  const same = endings(() => ({ ...NO_INPUT, answer: 1 }))
  expect(same.good).toBeLessThan(0.4)
  expect(same.lost).toBeGreaterThan(0.1)
  expect(same.lost).toBeLessThan(0.4)
})

test('walking away ends a talk', () => {
  const c = startStyle('talk')
  until(c, () => c.ended !== null, () => ({ ...NO_INPUT, moveY: 1 }))
  expect(c.ended).toBe('lost')
  expect(outcomeOf(c)).toMatchObject({ wayUsed: 'deal', finished: false })
})

test('a badly timed strike costs progress, and mashing the key does not pay', () => {
  let finished = 0
  for (let seed = 0; seed < 20; seed++) {
    const c = startStyle('timing', seed)
    for (let i = 0; i < 9 * 60 && !c.ended; i++) step(c, { ...NO_INPUT, act: i % 8 === 0 }, DT)
    if (c.ended) finished += 1
  }
  expect(finished).toBeLessThan(8)
})

test('a trail can only be followed in order', () => {
  const c = startStyle('trail')
  const { hidden } = c.activity as { hidden: (Point & { found: boolean })[] }
  c.player = { x: hidden[2].x, y: hidden[2].y }
  step(c, STAY, DT)
  expect(hidden.map((h) => h.found)).toEqual([false, false, false, false])
})

test('an empty mound points to the nearest thing left', () => {
  const c = startStyle('mounds')
  const a = c.activity as Extract<Clearing['activity'], { style: 'mounds' }>
  const empty = a.mounds.at(-1)!
  c.player = { x: empty.x, y: empty.y }
  step(c, STAY, DT)
  expect(empty.checked).toBe(true)
  expect(a.clue).toMatch(/^(north|south|east|west)$/)
})

test.each(['scattered', 'trail', 'mounds'])('hidden things (%s) are reachable and away from the exit', (style) => {
  for (let seed = 0; seed < 200; seed++) {
    const c = startStyle(style, seed)
    expect(warmth(c) !== null).toBe(style === 'scattered')
    const { hidden } = c.activity as { hidden: Point[] }
    for (const h of hidden) {
      expect(h.x > 10 && h.x < WIDTH - 60 && h.y > 40 && h.y < 256).toBe(true)
    }
  }
})

test('a long pause adds at most a tenth of a second', () => {
  const c = startWay('restore-fight', 0, 'restore')
  const before = c.activeSeconds
  step(c, NO_INPUT, 600)
  expect(c.activeSeconds - before).toBeCloseTo(0.1, 9)
})

test('time after an encounter ends is not counted', () => {
  const c = startStyle('talk')
  until(c, () => c.ended !== null, () => autopilot(c))
  const { activeSeconds } = c
  leave(c)
  expect(c.activeSeconds).toBe(activeSeconds)
})
