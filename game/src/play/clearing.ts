import type { Encounter } from '../rl/menu.ts'
import { createRng, uniform, type Rng } from '../rl/rng.ts'
import type { Outcome } from '../rl/score.ts'
import type { Trait } from '../rl/traits.ts'
import { waysOf } from './content.ts'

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
export const FOE_COUNT = 3
const FOE_HITS = 3
const FOE_SPEED = 42
const STRIKE_REACH = 32
const STRIKE_COOLDOWN = 0.35
const FOE_TOUCH = 13
const HURT_COOLDOWN = 1.1

const CALM_SECONDS = 2.4
const FLARE_SECONDS = 0.9
export const WARNING_SECONDS = 0.45
const RESTORE_SECONDS = 7

export const HIDDEN_COUNT = 3
const FIND_REACH = 15

const DEAL_ROUNDS = 3
const PATIENCE = 2
const PUSH_CHANCE = 0.6
const TALK_REACH = 75

/**
 * A normal time for each action, estimated from scripted play. If one is set too high, players who
 * like that action look less engaged than they are, so replace these with testers' real times.
 */
export const TYPICAL_SECONDS: Record<Trait, number> = { fight: 7, restore: 12, explore: 15, deal: 6 }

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

export type Activity =
  | { trait: 'fight'; foes: Foe[]; hearts: number; strikeWait: number; hurtWait: number }
  | { trait: 'restore'; progress: number; clock: number; burned: boolean }
  | { trait: 'explore'; hidden: (Point & { found: boolean })[] }
  | { trait: 'deal'; round: number; patience: number; wins: number; lastPush: 'won' | 'lost' | null }

export interface Clearing {
  encounter: Encounter
  rng: Rng
  player: Point
  activity: Activity | null
  activeSeconds: number
  /** How the encounter ended, or null while it is still open. */
  ended: 'finished' | 'lost' | null
  left: boolean
}

export function createClearing(encounter: Encounter, seed: number, y = ROAD_Y): Clearing {
  return {
    encounter,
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
    c.activity = begin(c, waysOf(c.encounter)[input.choose].trait)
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
    typicalSeconds: wayUsed ? TYPICAL_SECONDS[wayUsed] : 1,
  }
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

function begin(c: Clearing, trait: Trait): Activity {
  switch (trait) {
    case 'fight':
      return {
        trait, hearts: HEARTS, strikeWait: 0, hurtWait: HURT_COOLDOWN,
        foes: Array.from({ length: FOE_COUNT }, (_, i) => ({
          x: PROP.x + 60 * (i - 1), y: PROP.y - 30, hits: FOE_HITS, stunned: 0,
        })),
      }
    case 'restore':
      return { trait, progress: 0, clock: 0, burned: false }
    case 'explore':
      return { trait, hidden: hideThings(c.rng) }
    case 'deal':
      return { trait, round: 1, patience: PATIENCE, wins: 0, lastPush: null }
  }
}

/** One thing in each third of the clearing, so they are spread out and never beside the exit. */
function hideThings(rng: Rng): (Point & { found: boolean })[] {
  return Array.from({ length: HIDDEN_COUNT }, (_, i) => {
    const x = 50 + 125 * i + uniform(rng) * 100
    const above = uniform(rng) < 0.5
    const y = above ? 48 + uniform(rng) * 40 : 206 + uniform(rng) * 28
    return { x, y, found: false }
  })
}

function runActivity(c: Clearing, a: Activity, input: Input, seconds: number): void {
  switch (a.trait) {
    case 'fight': return fight(c, a, input, seconds)
    case 'restore': return restore(c, a, input, seconds)
    case 'explore': return explore(c, a)
    case 'deal': return deal(c, a, input)
  }
}

function fight(c: Clearing, a: Extract<Activity, { trait: 'fight' }>, input: Input, seconds: number): void {
  const { player } = c
  a.strikeWait = Math.max(0, a.strikeWait - seconds)
  a.hurtWait = Math.max(0, a.hurtWait - seconds)

  if (input.act && a.strikeWait === 0) {
    a.strikeWait = STRIKE_COOLDOWN
    const target = a.foes
      .filter((f) => distance(f, player) <= STRIKE_REACH)
      .sort((f, g) => distance(f, player) - distance(g, player))[0]
    if (target) {
      target.hits -= 1
      target.stunned = 0.4
      pushAway(target, player, 30)
      a.foes = a.foes.filter((f) => f.hits > 0)
      if (!a.foes.length) c.ended = 'finished'
    }
  }

  for (const foe of a.foes) {
    if (foe.stunned > 0) {
      foe.stunned -= seconds
      continue
    }
    const d = distance(foe, player)
    if (d > 1) {
      foe.x += ((player.x - foe.x) / d) * FOE_SPEED * seconds
      foe.y += ((player.y - foe.y) / d) * FOE_SPEED * seconds
    }
    if (distance(foe, player) <= FOE_TOUCH && a.hurtWait === 0) {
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

/** Calm, about to flare, or flaring. */
export function mood(clock: number): 'calm' | 'warning' | 'flare' {
  const t = clock % (CALM_SECONDS + FLARE_SECONDS)
  if (t >= CALM_SECONDS) return 'flare'
  return t >= CALM_SECONDS - WARNING_SECONDS ? 'warning' : 'calm'
}

function restore(c: Clearing, a: Extract<Activity, { trait: 'restore' }>, input: Input, seconds: number): void {
  a.clock += seconds
  const flaring = mood(a.clock) === 'flare'
  if (!flaring) a.burned = false
  if (!input.acting || distance(c.player, PROP) > REACH) return
  if (!flaring) {
    a.progress = Math.min(1, a.progress + seconds / RESTORE_SECONDS)
    if (a.progress === 1) c.ended = 'finished'
  } else if (!a.burned) {
    // Holding on through a flare costs progress, once per flare.
    a.burned = true
    a.progress = Math.max(0, a.progress - 0.15)
  }
}

function explore(c: Clearing, a: Extract<Activity, { trait: 'explore' }>): void {
  for (const h of a.hidden) {
    if (distance(h, c.player) <= FIND_REACH) h.found = true
  }
  if (a.hidden.every((h) => h.found)) c.ended = 'finished'
}

/** How close the nearest unfound thing is. */
export function warmth(c: Clearing): 'cold' | 'warm' | 'hot' | null {
  if (c.activity?.trait !== 'explore') return null
  const left = c.activity.hidden.filter((h) => !h.found)
  if (!left.length) return null
  const d = Math.min(...left.map((h) => distance(h, c.player)))
  return d < 45 ? 'hot' : d < 100 ? 'warm' : 'cold'
}

function deal(c: Clearing, a: Extract<Activity, { trait: 'deal' }>, input: Input): void {
  if (input.answer === 3 || distance(c.player, PROP) > TALK_REACH) {
    c.ended = 'lost'
  } else if (input.answer === 1) {
    c.ended = 'finished'
  } else if (input.answer === 2) {
    if (uniform(c.rng) < PUSH_CHANCE) {
      a.lastPush = 'won'
      a.wins += 1
    } else {
      a.lastPush = 'lost'
      a.patience -= 1
      if (a.patience === 0) c.ended = 'lost'
    }
    // After the last round there is nothing left to push for, so a deal still standing is struck.
    if (!c.ended && a.round === DEAL_ROUNDS) c.ended = 'finished'
    a.round += 1
  }
}
