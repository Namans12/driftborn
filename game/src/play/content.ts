import { encounterById, type Encounter } from '../rl/menu.ts'
import type { EncounterRecord } from '../rl/session.ts'
import type { Trait } from '../rl/traits.ts'
import { SCENES } from './scenes.ts'
import type { Talk } from './talk.ts'

/** What the player is called for each style. */
export const STYLE_NAME: Record<Trait, string> = {
  fight: 'Knight', restore: 'Healer', explore: 'Scholar', deal: 'Trickster',
}

interface Styles {
  fight: 'pack' | 'brute' | 'swift'
  restore: 'rhythm' | 'rounds' | 'timing'
  explore: 'scattered' | 'trail' | 'mounds'
}
/** Each action except talking can be played in three ways. */
export type Style<T extends keyof Styles = keyof Styles> = Styles[T]

interface Words {
  /** What the prompt says. */
  label: string
  /** What the player did, to follow "You". */
  deed: string
}
export interface SceneWays {
  fight?: Words & { style: Style<'fight'>; done: string }
  restore?: Words & { style: Style<'restore'>; done: string }
  explore?: Words & { style: Style<'explore'>; done: string }
  deal?: Words & { talk: Talk }
}
export type Way = Words & (
  | { trait: Exclude<Trait, 'deal'>; style: Style; done: string }
  | { trait: 'deal'; style: 'talk'; talk: Talk }
)

export type Prop =
  | 'tower' | 'shrine' | 'ox' | 'camp' | 'wreck' | 'den' | 'bridge' | 'collector' | 'ring'
  | 'wolf' | 'tree' | 'stag' | 'well' | 'bell' | 'garden' | 'mule' | 'courier' | 'mill'
  | 'crypt' | 'cave' | 'crater' | 'statue' | 'mosaic' | 'nest' | 'hermit' | 'chest' | 'mapmaker'
  | 'smuggler' | 'rider' | 'gambler' | 'farmer' | 'boat' | 'soldier' | 'cart' | 'tent' | 'goat'

export interface Scene {
  title: string
  intro: string
  prop: Prop
  /** Who the player fights, if they fight. */
  foe?: 'raider' | 'wolf' | 'ghost'
  ways: SceneWays
}

/** Sessions saved before there were several scenes for each encounter have no telling. */
export const sceneOf = (encounterId: string, telling = 0): Scene => SCENES[encounterId][telling]

/** Pairs where the main way sits on E. In the others it sits on F, which keeps the keys balanced. */
const MAIN_ON_E = new Set(['fight-restore', 'fight-explore', 'explore-deal'])

/** The two ways to solve an encounter, in the order [E, F]. */
export function waysOf({ id, main, second }: Encounter, telling = 0): [Way, Way] {
  const { ways } = sceneOf(id, telling)
  const way = (trait: Trait): Way =>
    trait === 'deal' ? { trait, style: 'talk', ...ways.deal! } : { trait, ...ways[trait]! }
  const mainFirst = MAIN_ON_E.has(`${main}-${second}`) || MAIN_ON_E.has(`${second}-${main}`)
  return mainFirst ? [way(main), way(second)] : [way(second), way(main)]
}

export function deedOf({ encounterId, telling, outcome }: EncounterRecord): string {
  return waysOf(encounterById(encounterId), telling).find((w) => w.trait === outcome.wayUsed)!.deed
}

/** The last thing the player finished, long enough ago for word to have got around. */
export function rumourFrom(records: readonly EncounterRecord[]): string | null {
  const known = records.slice(0, -2).filter((r) => r.outcome.finished).at(-1)
  return known ? deedOf(known) : null
}
