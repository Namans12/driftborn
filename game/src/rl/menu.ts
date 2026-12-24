import { dot } from './linalg.ts'
import { TRAITS, type Trait } from './traits.ts'

export interface Encounter {
  id: string
  /** The two ways to solve it. */
  main: Trait
  second: Trait
  features: number[]
}

const MAIN_WEIGHT = 0.9
const SECOND_WEIGHT = 0.45
const OFFSET = 0.5

function makeEncounter(main: Trait, second: Trait): Encounter {
  const length = Math.hypot(MAIN_WEIGHT, SECOND_WEIGHT)
  const features = TRAITS.map((t) => (t === main ? MAIN_WEIGHT : t === second ? SECOND_WEIGHT : 0) / length)
  return { id: `${main}-${second}`, main, second, features: [...features, OFFSET] }
}

/** One encounter for every ordered pair of traits. */
export const MENU: readonly Encounter[] = TRAITS.flatMap((main) =>
  TRAITS.filter((second) => second !== main).map((second) => makeEncounter(main, second)),
)

export function encounterById(id: string): Encounter {
  const found = MENU.find((e) => e.id === id)
  if (!found) throw new Error(`Unknown encounter: ${id}`)
  return found
}

/** The candidate a player with these preferences should like most. Ties go to the first. */
export function bestEncounter(preferences: readonly number[], candidates: readonly Encounter[]): Encounter {
  let best = candidates[0]
  for (const e of candidates) {
    if (dot(e.features, preferences) > dot(best.features, preferences)) best = e
  }
  return best
}
