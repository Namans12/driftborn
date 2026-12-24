import type { Encounter } from '../rl/menu.ts'
import { createRng, randomInt, shuffle, uniform, type Rng } from '../rl/rng.ts'
import type { Outcome } from '../rl/score.ts'
import type { Trait } from '../rl/traits.ts'
import { sceneOf, waysOf, type Style, type Way } from './content.ts'
import { START_TRUST, answerTalk, readingSeconds, type Terms, type Tone } from './talk.ts'

/** The rules of one clearing, with no graphics. Distances are in pixels of a 480 x 270 screen. */
export const WIDTH = 480
export const HEIGHT = 270
export const ROAD_Y = 180
export const PROP: Point = { x: 250, y: 100 }
export const REACH = 42

const EDGE = { left: 10, right: WIDTH - 4, top: 40, bottom: HEIGHT - 14 }
const WALK_SPEED = 95
/** Longest step the rules accept, so a stalled or hidden tab cannot add time. */
const MAX_STEP = 0.1

export const HEARTS = 3
const STRIKE_REACH = 32
const STRIKE_COOLDOWN = 0.35
const HURT_COOLDOWN = 1.1
/** A pack surrounds you, a brute winds up and charges, and swift foes fall in one hit but come fast. */
const FOES: Record<Style<'fight'>, { count: number; hits: number; speed: number; touch: number; knock: number }> = {
  pack: { count: 3, hits: 3, speed: 42, touch: 13, knock: 30 },
  brute: { count: 1, hits: 8, speed: 34, touch: 20, knock: 9 },
  swift: { count: 5, hits: 1, speed: 58, touch: 12, knock: 0 },
}
export const MOST_FOES = 5
const CHARGE = { every: 2.4, windUp: 0.55, last: 0.45, speed: 190 }

const CALM_SECONDS = 2.4
const FLARE_SECONDS = 0.9
export const WARNING_SECONDS = 0.45
const RHYTHM_SECONDS = 7

/** Around the prop, for tending three places in turn. */
const SPOTS: readonly Point[] = [{ x: -40, y: 4 }, { x: 40, y: 4 }, { x: 0, y: 36 }]
export const SPOT_REACH = 15
const SPOT_SECONDS = 2.3
/** Share of a spot lost per second while it is left unfinished. */
const SPOT_FADE = 0.06

export const TIMING_HITS = 5
export const BAND = 0.26
const MARKER_SECONDS = 1.5

const FIND_REACH = 15
const HIDDEN_COUNT = 3
const TRAIL_LENGTH = 4
export const MOST_HIDDEN = 4
export const MOST_MOUNDS = 7

const TALK_REACH = 75

/**
 * A normal time for each way of doing an action, estimated from scripted play. If one is set too high,
 * players who like that action look less engaged than they are, so replace these with testers' real
 * times. Talks are timed by how much there is to read.
 */
const TYPICAL_SECONDS: Record<Style, number> = {
  pack: 7, brute: 9, swift: 6,
  rhythm: 12, rounds: 11, timing: 8,
  scattered: 15, trail: 11, mounds: 12,
}

export interface Point {
  x: number
  y: number
}

export interface Input {
  /** Each -1, 0 or 1. */
  moveX: number
  moveY: number
  /** Pressed on this step. */
  choose: 0 | 1 | null
  act: boolean
  answer: 1 | 2 | 3 | null
  /** Held down. */
  acting: boolean
}

export const NO_INPUT: Input = { moveX: 0, moveY: 0, choose: null, act: false, answer: null, acting: false }

export interface Foe extends Point {
  hits: number
  stunned: number
}
export interface Hidden extends Point {
  found: boolean
}

export type Activity =
  | { trait: 'fight'; style: Style<'fight'>; foes: Foe[]; hearts: number; strikeWait: number; hurtWait: number; clock: number; charge: Point | null }
  | { trait: 'restore'; style: 'rhythm'; progress: number; clock: number; burned: boolean }
  | { trait: 'restore'; style: 'rounds'; spots: (Point & { progress: number })[] }
  | { trait: 'restore'; style: 'timing'; clock: number; hits: number; band: number; last: 'hit' | 'miss' | null }
  | { trait: 'explore'; style: 'scattered' | 'trail'; hidden: Hidden[] }
  | { trait: 'explore'; style: 'mounds'; hidden: Hidden[]; mounds: (Point & { checked: boolean })[]; clue: string | null }
  | { trait: 'deal'; style: 'talk'; exchange: number; trust: number; order: Tone[]; last: 'liked' | 'shrugged' | 'disliked' | null; terms: Terms | null }
type Doing<S extends Activity['style']> = Extract<Activity, { style: S }>

export interface Clearing {
  encounter: Encounter
  /** Which of the encounter's scenes this is. */
  telling: number
  /** Something the player did earlier that people here have heard about. */
  rumour: string | null
  rng: Rng
  player: Point
  activity: Activity | null
  activeSeconds: number
  /** How the encounter ended, or null while it is still open. */
  ended: 'finished' | 'lost' | null
  left: boolean
}

export function createClearing(encounter: Encounter, seed: number, options: {
  telling?: number; y?: number; rumour?: string | null
} = {}): Clearing {
  const { telling = 0, y = ROAD_Y, rumour = null } = options
  return {
    encounter, telling, rumour,
    rng: createRng(seed),
    player: { x: 16, y: clamp(y, EDGE.top, EDGE.bottom) },
    activity: null,
    activeSeconds: 0,
    ended: null,
    left: false,
  }
}

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

export function canChoose(c: Clearing): boolean {
  return !c.activity && !c.ended && distance(c.player, PROP) <= REACH
}

export function step(c: Clearing, input: Input, elapsed: number): void {
  if (c.left) return
  const seconds = clamp(elapsed, 0, MAX_STEP)
  walk(c.player, input, seconds)

  if (input.choose !== null && canChoose(c)) {
    c.activity = begin(c, waysOf(c.encounter, c.telling)[input.choose])
  } else if (c.activity && !c.ended) {
    c.activeSeconds += seconds
    runActivity(c, c.activity, input, seconds)
  }

  if (c.player.x >= EDGE.right) c.left = true
}

export function outcomeOf(c: Clearing): Outcome {
  const wayUsed = c.activity?.trait ?? null
  return {
    wayUsed,
    finished: c.ended === 'finished',
    activeSeconds: c.activeSeconds,
    typicalSeconds: wayUsed ? typicalSeconds(c.encounter, c.telling, wayUsed) : 1,
  }
}

export function typicalSeconds(encounter: Encounter, telling: number, trait: Trait): number {
  const way = waysOf(encounter, telling).find((w) => w.trait === trait)!
  return way.trait === 'deal' ? readingSeconds(way.talk) : TYPICAL_SECONDS[way.style]
}

function walk(player: Point, { moveX, moveY }: Input, seconds: number): void {
  const length = Math.hypot(moveX, moveY)
  if (!length) return
  moveTo(player, player.x + (moveX / length) * WALK_SPEED * seconds, player.y + (moveY / length) * WALK_SPEED * seconds)
}

function moveTo(p: Point, x: number, y: number): void {
  p.x = clamp(x, EDGE.left, EDGE.right)
  p.y = clamp(y, EDGE.top, EDGE.bottom)
}

/** Moves p directly away from a point, without pushing it off the end of the road. */
function pushAway(p: Point, from: Point, by: number): void {
  const d = distance(p, from) || 1
  const x = p.x + ((p.x - from.x) / d) * by
  moveTo(p, Math.min(x, EDGE.right - 20), p.y + ((p.y - from.y) / d) * by)
}

function begin(c: Clearing, way: Way): Activity {
  switch (way.style) {
    case 'pack': case 'brute': case 'swift': {
      const { count, hits } = FOES[way.style]
      return {
        trait: 'fight', style: way.style, hearts: HEARTS, strikeWait: 0, hurtWait: HURT_COOLDOWN, clock: 0, charge: null,
        foes: Array.from({ length: count }, (_, i) => ({
          // Swift foes arrive in a loose line, so they do not all land at once.
          ...(way.style === 'swift'
            ? { x: PROP.x + (i % 2 ? 1 : -1) * (60 + 38 * i), y: PROP.y - 45 + 14 * i }
            : { x: PROP.x + 60 * (i - (count - 1) / 2), y: PROP.y - 30 }),
          hits, stunned: 0,
        })),
      }
    }
    case 'rhythm': return { trait: 'restore', style: 'rhythm', progress: 0, clock: 0, burned: false }
    case 'rounds': return { trait: 'restore', style: 'rounds', spots: SPOTS.map((s) => ({ x: PROP.x + s.x, y: PROP.y + s.y, progress: 0 })) }
    case 'timing': return { trait: 'restore', style: 'timing', clock: 0, hits: 0, band: newBand(c.rng), last: null }
    case 'scattered': return { trait: 'explore', style: 'scattered', hidden: scatter(c.rng) }
    case 'trail': return { trait: 'explore', style: 'trail', hidden: layTrail(c.rng) }
    case 'mounds': return { trait: 'explore', style: 'mounds', clue: null, ...buryThings(c.rng) }
    case 'talk': return { trait: 'deal', style: 'talk', exchange: 0, trust: START_TRUST, order: newOrder(c.rng), last: null, terms: null }
  }
}

function runActivity(c: Clearing, a: Activity, input: Input, seconds: number): void {
  switch (a.style) {
    case 'pack': case 'brute': case 'swift': return fight(c, a, input, seconds)
    case 'rhythm': return restoreRhythm(c, a, input, seconds)
    case 'rounds': return restoreRounds(c, a, input, seconds)
    case 'timing': return restoreTiming(c, a, input, seconds)
    case 'scattered': case 'trail': case 'mounds': return explore(c, a)
    case 'talk': return talk(c, a, input)
  }
}

function fight(c: Clearing, a: Extract<Activity, { trait: 'fight' }>, input: Input, seconds: number): void {
  const { player } = c
  const kind = FOES[a.style]
  a.strikeWait = Math.max(0, a.strikeWait - seconds)
  a.hurtWait = Math.max(0, a.hurtWait - seconds)
  a.clock += seconds

  if (input.act && a.strikeWait === 0) {
    a.strikeWait = STRIKE_COOLDOWN
    const target = a.foes
      .filter((f) => distance(f, player) <= STRIKE_REACH)
      .sort((f, g) => distance(f, player) - distance(g, player))[0]
    if (target) {
      target.hits -= 1
      // A brute cannot be held off by striking alone.
      target.stunned = a.style === 'brute' ? 0.12 : 0.4
      pushAway(target, player, kind.knock)
      a.foes = a.foes.filter((f) => f.hits > 0)
      if (!a.foes.length) c.ended = 'finished'
    }
  }

  const phase = a.style === 'brute' ? bruteMood(a.clock) : 'walking'
  for (const foe of a.foes) {
    if (foe.stunned > 0 && phase === 'walking') {
      foe.stunned -= seconds
      continue
    }
    if (phase === 'winding up') {
      // It commits to where the player is now, so stepping aside works.
      a.charge = { x: player.x - foe.x, y: player.y - foe.y }
    } else if (phase === 'charging' && a.charge) {
      const length = Math.hypot(a.charge.x, a.charge.y) || 1
      moveTo(foe, foe.x + (a.charge.x / length) * CHARGE.speed * seconds, foe.y + (a.charge.y / length) * CHARGE.speed * seconds)
    } else {
      const d = distance(foe, player)
      if (d > 1) {
        foe.x += ((player.x - foe.x) / d) * kind.speed * seconds
        foe.y += ((player.y - foe.y) / d) * kind.speed * seconds
      }
    }
    if (distance(foe, player) <= kind.touch && a.hurtWait === 0 && phase !== 'winding up') {
      a.hearts -= 1
      a.hurtWait = HURT_COOLDOWN
      pushAway(player, foe, 22)
      if (a.hearts === 0) {
        c.ended = 'lost'
        moveTo(player, Math.min(player.x, EDGE.right - 20), ROAD_Y)
        return
      }
    }
  }
}

export function bruteMood(clock: number): 'walking' | 'winding up' | 'charging' {
  const t = clock % (CHARGE.every + CHARGE.windUp + CHARGE.last)
  return t < CHARGE.every ? 'walking' : t < CHARGE.every + CHARGE.windUp ? 'winding up' : 'charging'
}

/** Calm, about to flare, or flaring. */
export function mood(clock: number): 'calm' | 'warning' | 'flare' {
  const t = clock % (CALM_SECONDS + FLARE_SECONDS)
  if (t >= CALM_SECONDS) return 'flare'
  return t >= CALM_SECONDS - WARNING_SECONDS ? 'warning' : 'calm'
}

function restoreRhythm(c: Clearing, a: Doing<'rhythm'>, input: Input, seconds: number): void {
  a.clock += seconds
  const flaring = mood(a.clock) === 'flare'
  if (!flaring) a.burned = false
  if (!input.acting || distance(c.player, PROP) > REACH) return
  if (!flaring) {
    a.progress = Math.min(1, a.progress + seconds / RHYTHM_SECONDS)
    if (a.progress === 1) c.ended = 'finished'
  } else if (!a.burned) {
    // Holding on through a flare costs progress, once per flare.
    a.burned = true
    a.progress = Math.max(0, a.progress - 0.15)
  }
}

function restoreRounds(c: Clearing, a: Doing<'rounds'>, input: Input, seconds: number): void {
  for (const spot of a.spots) {
    if (spot.progress === 1) continue
    const tending = input.acting && distance(c.player, spot) <= SPOT_REACH
    spot.progress = clamp(spot.progress + (tending ? seconds / SPOT_SECONDS : -SPOT_FADE * seconds), 0, 1)
  }
  if (a.spots.every((s) => s.progress === 1)) c.ended = 'finished'
}

const newBand = (rng: Rng) => BAND / 2 + 0.05 + uniform(rng) * (0.9 - BAND)

/** Where the marker is on its way back and forth, from 0 to 1. */
export function markerAt(clock: number): number {
  const t = (clock / MARKER_SECONDS) % 2
  return t < 1 ? t : 2 - t
}

function restoreTiming(c: Clearing, a: Doing<'timing'>, input: Input, seconds: number): void {
  a.clock += seconds
  if (!input.act || distance(c.player, PROP) > REACH) return
  if (Math.abs(markerAt(a.clock) - a.band) <= BAND / 2) {
    a.hits += 1
    a.last = 'hit'
    a.band = newBand(c.rng)
    if (a.hits === TIMING_HITS) c.ended = 'finished'
  } else {
    a.hits = Math.max(0, a.hits - 1)
    a.last = 'miss'
  }
}

/** One thing in each third of the clearing, so they are spread out and never beside the exit. */
function scatter(rng: Rng): Hidden[] {
  return Array.from({ length: HIDDEN_COUNT }, (_, i) => {
    const x = 50 + 125 * i + uniform(rng) * 100
    const above = uniform(rng) < 0.5
    const y = above ? 48 + uniform(rng) * 40 : 206 + uniform(rng) * 28
    return { x, y, found: false }
  })
}

/** Each thing lies a good walk from the last, on the other side of the road. */
function layTrail(rng: Rng): Hidden[] {
  const things: Hidden[] = []
  let above = uniform(rng) < 0.5
  let x = PROP.x
  for (let i = 0; i < TRAIL_LENGTH; i++) {
    const right = x < 130 || (x < 320 && uniform(rng) < 0.5)
    x = clamp(x + (right ? 1 : -1) * (60 + uniform(rng) * 60), 45, 405)
    things.push({ x, y: above ? 52 + uniform(rng) * 34 : 208 + uniform(rng) * 28, found: false })
    above = !above
  }
  return things
}

function buryThings(rng: Rng): { hidden: Hidden[]; mounds: (Point & { checked: boolean })[] } {
  const places = [60, 150, 330, 400].flatMap((x) => [64, 224].map((y) => ({ x, y })))
  const mounds = shuffle(rng, places).slice(0, MOST_MOUNDS)
    .map(({ x, y }) => ({ x: x + randomInt(rng, 21) - 10, y: y + randomInt(rng, 17) - 8, checked: false }))
  return { mounds, hidden: mounds.slice(0, HIDDEN_COUNT).map(({ x, y }) => ({ x, y, found: false })) }
}

function explore(c: Clearing, a: Extract<Activity, { trait: 'explore' }>): void {
  const near = (p: Point) => distance(p, c.player) <= FIND_REACH
  if (a.style === 'trail') {
    const next = nextOnTrail(a.hidden)
    if (next && near(next)) next.found = true
  } else {
    for (const h of a.hidden) if (near(h)) h.found = true
  }
  if (a.style === 'mounds') {
    const here = a.mounds.find((m) => !m.checked && near(m))
    if (here) {
      here.checked = true
      const left = a.hidden.filter((h) => !h.found).sort((g, h) => distance(g, here) - distance(h, here))
      a.clue = left.length ? directionTo(here, left[0]) : null
    }
  }
  if (a.hidden.every((h) => h.found)) c.ended = 'finished'
}

export const nextOnTrail = (hidden: Hidden[]) => hidden.find((h) => !h.found)

function directionTo(from: Point, to: Point): string {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north'
}

/** How close the nearest unfound thing is, when there is nothing else to go by. */
export function warmth(c: Clearing): 'cold' | 'warm' | 'hot' | null {
  if (c.activity?.style !== 'scattered') return null
  const left = c.activity.hidden.filter((h) => !h.found)
  if (!left.length) return null
  const d = Math.min(...left.map((h) => distance(h, c.player)))
  return d < 45 ? 'hot' : d < 100 ? 'warm' : 'cold'
}

/** Shuffled every time, so no key always means the same tone. */
const newOrder = (rng: Rng) => shuffle<Tone>(rng, ['kind', 'blunt', 'sly'])

function talk(c: Clearing, a: Doing<'talk'>, input: Input): void {
  if (distance(c.player, PROP) > TALK_REACH) {
    c.ended = 'lost'
    return
  }
  if (input.answer === null) return
  const { talk } = sceneOf(c.encounter.id, c.telling).ways.deal!
  const result = answerTalk(talk, a.exchange, a.trust, a.order[input.answer - 1])
  a.trust = result.trust
  a.last = result.reaction
  a.exchange += 1
  a.order = newOrder(c.rng)
  if (result.over) {
    a.terms = result.over
    c.ended = result.over === 'lost' ? 'lost' : 'finished'
  }
}
