import type { Encounter } from '../src/rl/menu.ts'
import { normal, randomInt, uniform, type Rng } from '../src/rl/rng.ts'
import type { Outcome } from '../src/rl/score.ts'
import { CHARACTER_TRAIT, TRAITS, type Character } from '../src/rl/traits.ts'
import { USUAL, expectedScore, makeStyle, playEncounter, type Style, type Temper } from './players.ts'

/** A simulated player. `recent` holds every encounter so far, oldest first, and n counts from 0. */
export interface Player {
  play(e: Encounter, n: number, recent: readonly Encounter[], rng: Rng): Outcome
  /** Average engagement score this encounter would get right now. */
  expected(e: Encounter, n: number, recent: readonly Encounter[]): number
}
export type World = (character: Character, rng: Rng) => Player

const pickFrom = <T>(rng: Rng, list: readonly T[]) => list[randomInt(rng, list.length)]
const own = (c: Character) => CHARACTER_TRAIT[c]
const other = (c: Character, rng: Rng) => pickFrom(rng, TRAITS.filter((t) => t !== own(c)))
const person = (styleAt: (n: number) => Style, temper: Partial<Temper> = {}): Player => {
  const t = { ...USUAL, ...temper }
  return {
    play: (e, n, recent, rng) => playEncounter(styleAt(n), e, rng, t, recent),
    expected: (e, n, recent) => expectedScore(styleAt(n), e, t, recent),
  }
}
const steady = (s: Style, temper?: Partial<Temper>) => person(() => s, temper)
const blend = (a: Style, b: Style, x: number) =>
  Object.fromEntries(TRAITS.map((t) => [t, (1 - x) * a[t] + x * b[t]])) as Style
const against = (clarity: number, temper?: Partial<Temper>): World => (c, rng) =>
  steady(makeStyle(other(c, rng), clarity, rng), temper)
const trueTo = (temper?: Partial<Temper>): World => (c, rng) => steady(makeStyle(own(c), 1, rng), temper)

/** 18 kinds of player that everyone designing an RL could see. */
export const KNOWN: Record<string, World> = {
  'true to character': trueTo(),
  'against character': against(1),
  'weak preferences': against(0.5),
  'switch halfway': (c, rng) => { const a = makeStyle(own(c), 1, rng), b = makeStyle(other(c, rng), 1, rng); return person((n) => (n < 12 ? a : b)) },
  'switch at any time': (c, rng) => {
    const a = makeStyle(pickFrom(rng, TRAITS), 1, rng), b = makeStyle(pickFrom(rng, TRAITS), 1, rng), at = 4 + randomInt(rng, 16)
    return person((n) => (n < at ? a : b))
  },
  'slow drift': (c, rng) => { const a = makeStyle(own(c), 1, rng), b = makeStyle(other(c, rng), 1, rng); return person((n) => blend(a, b, Math.min(1, Math.max(0, (n - 4) / 14)))) },
  'two favourites': (c, rng) => {
    const first = pickFrom(rng, TRAITS), second = pickFrom(rng, TRAITS.filter((t) => t !== first)), s = makeStyle(first, 1, rng)
    return steady({ ...s, [second]: s[first] - 0.1 })
  },
  'no clear type': (c, rng) => steady(Object.fromEntries(TRAITS.map((t) => [t, 0.6 * normal(rng)])) as Style),
  'bored by repeats': against(1, { boredom: 0.8 }),
  'tires of one kind': against(1, { tiring: 2 }),
  'true but tires': trueTo({ tiring: 2, boredom: 0.4 }),
  'wants novelty': against(0.7, { tiring: 1.2, boredom: 1.2 }),
  'stops for everything': against(1, { eagerness: 2 }),
  'hard to please': against(1, { eagerness: -0.6 }),
  'ways mean little': against(1, { wayPickiness: 0.3 }),
  'takes the quick way': against(1, { wayPickiness: 0.8, habit: 'deal' }),
  'fights out of habit': against(1, { wayPickiness: 0.8, habit: 'fight' }),
  'erratic and bored': (c, rng) => against(0.8, { eagerness: 0.2 + uniform(rng), pickiness: 1.3, wayPickiness: 1.2, boredom: 0.5 })(c, rng),
}
