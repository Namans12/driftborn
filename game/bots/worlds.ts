import type { Tuning } from '../src/rl/learner.ts'
import { MENU } from '../src/rl/menu.ts'
import { mean } from '../src/rl/results.ts'
import { createRng, normal, randomInt, uniform, type Rng } from '../src/rl/rng.ts'
import { SESSION_LENGTH, SWITCH_AFTER, nextEncounter, recordOutcome, startSession } from '../src/rl/session.ts'
import { CHARACTERS, CHARACTER_TRAIT, TRAITS, type Character, type Trait } from '../src/rl/traits.ts'
import { USUAL, expectedScore, makeStyle, playEncounter, type Style, type Temper } from './players.ts'

/** Kinds of simulated players. Settings are tuned on one group and judged on the other. */
interface Player {
  character: Character
  styleAt: (encounter: number) => Style
  temper: Temper
}
type World = (character: Character, rng: Rng) => Player

const pickFrom = <T>(rng: Rng, list: readonly T[]) => list[randomInt(rng, list.length)]
const otherTrait = (c: Character, rng: Rng) => pickFrom(rng, TRAITS.filter((t) => t !== CHARACTER_TRAIT[c]))
const steady = (character: Character, style: Style, temper = USUAL): Player => ({ character, styleAt: () => style, temper })
const blend = (a: Style, b: Style, share: number) =>
  Object.fromEntries(TRAITS.map((t) => [t, (1 - share) * a[t] + share * b[t]])) as Style

const against = (clarity: number, temper = USUAL): World => (c, rng) =>
  steady(c, makeStyle(otherTrait(c, rng), clarity, rng), temper)
const switching = (temper = USUAL): World => (character, rng) => {
  const before = makeStyle(CHARACTER_TRAIT[character], 1, rng)
  const after = makeStyle(otherTrait(character, rng), 1, rng)
  return { character, temper, styleAt: (n) => (n < SWITCH_AFTER ? before : after) }
}

export const TUNE_ON: Record<string, World> = {
  'true to character': (c, rng) => steady(c, makeStyle(CHARACTER_TRAIT[c], 1, rng)),
  'against character': against(1),
  'weak preferences': against(0.5),
  'switch halfway': switching(),
  'easily bored': against(1, { ...USUAL, boredom: 0.8 }),
  'always takes the quick way': against(1, { ...USUAL, wayPickiness: 0.8, habit: 'deal' }),
  'ways mean little': against(1, { ...USUAL, wayPickiness: 0.3 }),
}

export const JUDGE_ON: Record<string, World> = {
  'two favourites': (c, rng) => {
    const first = pickFrom(rng, TRAITS)
    const second = pickFrom(rng, TRAITS.filter((t) => t !== first))
    const style = makeStyle(first, 1, rng)
    return steady(c, { ...style, [second]: style[first] - 0.1 })
  },
  'no clear type': (c, rng) => steady(c, Object.fromEntries(TRAITS.map((t) => [t, 0.6 * normal(rng)])) as Style),
  'slow drift': (character, rng) => {
    const before = makeStyle(CHARACTER_TRAIT[character], 1, rng)
    const after = makeStyle(otherTrait(character, rng), 1, rng)
    return { character, temper: USUAL, styleAt: (n) => blend(before, after, Math.min(1, Math.max(0, (n - 4) / 14))) }
  },
  'switch at any time': (character, rng) => {
    const before = makeStyle(pickFrom(rng, TRAITS), 1, rng)
    const after = makeStyle(pickFrom(rng, TRAITS), 1, rng)
    const at = 4 + randomInt(rng, 16)
    return { character, temper: USUAL, styleAt: (n) => (n < at ? before : after) }
  },
  'stops for everything': against(1, { ...USUAL, eagerness: 2 }),
  'explores out of habit': against(0.7, { ...USUAL, wayPickiness: 0.5, habit: 'explore' }),
  'fights out of habit': against(1, { ...USUAL, wayPickiness: 0.8, habit: 'fight' }),
  'erratic and bored': (c, rng) =>
    against(0.8, { eagerness: 0.2 + uniform(rng), pickiness: 1.3, wayPickiness: 1.2, boredom: 0.5 })(c, rng),
}

export interface Measured {
  /** Expected engagement on each source's picks. */
  rl: number
  fixed: number
  random: number
  /** If the RL's places had always held the encounter this player would like best right then. */
  perfect: number
  /** Share of the way from random picks to perfect ones. */
  captured: number
  /** How many different encounters the RL's 12 picks held. */
  variety: number
}

export function measure(world: World, players: number, seed: number, tuning?: Tuning): Measured {
  const rng = createRng(seed)
  const totals = { rl: [] as number[], fixed: [] as number[], random: [] as number[] }
  const perfect: number[] = []
  const variety: number[] = []
  for (let i = 0; i < players; i++) {
    const player = world(CHARACTERS[i % CHARACTERS.length], rng)
    const session = startSession({ character: player.character, mode: 'natural', seed: randomInt(rng, 2 ** 32), tuning })
    const own = createRng(randomInt(rng, 2 ** 32))
    const recent: string[] = []
    const picks = new Set<string>()
    for (let n = 0; n < SESSION_LENGTH; n++) {
      const { encounter, source } = nextEncounter(session)!
      const style = player.styleAt(n)
      totals[source].push(expectedScore(style, encounter, player.temper, recent))
      if (source === 'rl') {
        picks.add(encounter.id)
        perfect.push(Math.max(...MENU.filter((e) => e.id !== recent.at(-1))
          .map((e) => expectedScore(style, e, player.temper, recent))))
      }
      recordOutcome(session, playEncounter(style, encounter, own, player.temper, recent))
      recent.push(encounter.id)
    }
    variety.push(picks.size)
  }
  const [rl, fixed, random, best] = [totals.rl, totals.fixed, totals.random, perfect].map(mean)
  return { rl, fixed, random, perfect: best, captured: (rl - random) / (best - random), variety: mean(variety) }
}

/** The style the RL is asked to spot, for the two detection checks. */
export function detection(players: number, seed: number, tuning?: Tuning): { by12: number; switchBy8: number } {
  const rng = createRng(seed)
  const run = (character: Character, before: Style, after: Style): Trait[] => {
    const session = startSession({ character, mode: 'natural', seed: randomInt(rng, 2 ** 32), tuning })
    const own = createRng(randomInt(rng, 2 ** 32))
    for (let n = 0; n < SWITCH_AFTER + 8; n++) {
      const { encounter } = nextEncounter(session)!
      recordOutcome(session, playEncounter(n < SWITCH_AFTER ? before : after, encounter, own))
    }
    return session.records.map((r) => r.top)
  }
  let by12 = 0
  let switched = 0
  for (let i = 0; i < players; i++) {
    const character = CHARACTERS[i % CHARACTERS.length]
    const liked = otherTrait(character, rng)
    const style = makeStyle(liked, 1, rng)
    if (run(character, style, style)[11] === liked) by12 += 1
    const other = CHARACTER_TRAIT[CHARACTERS.find((c) => c !== character)!]
    if (run(character, makeStyle(CHARACTER_TRAIT[character], 1, rng), makeStyle(other, 1, rng))[SWITCH_AFTER + 7] === other) switched += 1
  }
  return { by12: by12 / players, switchBy8: switched / players }
}
