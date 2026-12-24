import type { Encounter } from '../rl/menu.ts'
import type { Trait } from '../rl/traits.ts'

export type Prop =
  | 'tower' | 'camp' | 'bridge' | 'wolf' | 'well' | 'mule' | 'crypt' | 'statue' | 'hermit' | 'smuggler' | 'farmer' | 'cart'

/** What the player is called for each style. */
export const STYLE_NAME: Record<Trait, string> = {
  fight: 'Knight', restore: 'Healer', explore: 'Scholar', deal: 'Trickster',
}

export interface Way {
  trait: Trait
  /** What the prompt says. */
  label: string
  done: string
}

export interface Scene {
  title: string
  intro: string
  prop: Prop
  /** Who the player fights, if they fight. */
  foe: 'raider' | 'wolf' | 'ghost'
  ways: Partial<Record<Trait, { label: string; done: string }>>
}

export const SCENES: Record<string, Scene> = {
  'fight-restore': {
    title: 'The burning watchtower', intro: 'Raiders have set the watchtower alight.', prop: 'tower', foe: 'raider',
    ways: {
      fight: { label: 'Drive off the raiders', done: 'The raiders run for the hills.' },
      restore: { label: 'Put out the fire', done: 'The fire dies. The tower still stands.' },
    },
  },
  'fight-explore': {
    title: 'The bandit camp', intro: 'Bandits are guarding a camp full of stolen goods.', prop: 'camp', foe: 'raider',
    ways: {
      fight: { label: 'Fight the bandits', done: 'The bandits scatter and leave everything behind.' },
      explore: { label: 'Look for the stolen goods', done: 'You slip away with everything they stole.' },
    },
  },
  'fight-deal': {
    title: 'The toll bridge', intro: 'Two thugs are charging travellers to cross.', prop: 'bridge', foe: 'raider',
    ways: {
      fight: { label: 'Fight the thugs', done: 'The bridge is free to cross again.' },
      deal: { label: 'Talk down the toll', done: 'They grumble, and wave you across.' },
    },
  },
  'restore-fight': {
    title: 'The wounded wolf', intro: 'A wounded wolf snarls in the grass. Its pack is close.', prop: 'wolf', foe: 'wolf',
    ways: {
      restore: { label: 'Tend its wound', done: 'It limps off, then looks back once.' },
      fight: { label: 'Fight the pack', done: 'The pack breaks and runs.' },
    },
  },
  'restore-explore': {
    title: 'The poisoned well', intro: 'The village well has turned black.', prop: 'well', foe: 'raider',
    ways: {
      restore: { label: 'Cleanse the well', done: 'The water runs clear.' },
      explore: { label: 'Search for the poison', done: 'You find three empty vials. Someone did this.' },
    },
  },
  'restore-deal': {
    title: 'The fallen mule', intro: "A trader's mule has collapsed under its load.", prop: 'mule', foe: 'raider',
    ways: {
      restore: { label: 'Nurse the mule', done: 'The mule stands up and tries to eat your sleeve.' },
      deal: { label: 'Bargain for the load', done: 'A lighter mule, and a fair price.' },
    },
  },
  'explore-fight': {
    title: 'The open crypt', intro: 'A crypt hangs open. Something moves inside.', prop: 'crypt', foe: 'ghost',
    ways: {
      explore: { label: 'Search the grounds', done: 'Three old names, brushed clean.' },
      fight: { label: 'Fight what guards it', done: 'The crypt falls silent.' },
    },
  },
  'explore-restore': {
    title: 'The broken statue', intro: 'A broken statue lies half buried in moss.', prop: 'statue', foe: 'raider',
    ways: {
      explore: { label: 'Find the missing pieces', done: 'You find all three pieces. It had a kind face.' },
      restore: { label: 'Repair the statue', done: 'It stands again, a little crooked.' },
    },
  },
  'explore-deal': {
    title: "The hermit's secret", intro: 'A hermit says something is buried here.', prop: 'hermit', foe: 'raider',
    ways: {
      explore: { label: 'Search for it yourself', done: 'The hermit was telling the truth.' },
      deal: { label: "Buy the hermit's map", done: 'The map is real. So is the smile.' },
    },
  },
  'deal-fight': {
    title: 'The smuggler', intro: 'A smuggler offers you a deal, one hand on a knife.', prop: 'smuggler', foe: 'raider',
    ways: {
      deal: { label: 'Hear the offer', done: 'You shake on it. The knife goes away.' },
      fight: { label: "Fight the smuggler's crew", done: 'The crew leaves faster than it came.' },
    },
  },
  'deal-restore': {
    title: 'The dying field', intro: 'A farmer wants to sell a field of dying crops.', prop: 'farmer', foe: 'raider',
    ways: {
      deal: { label: 'Make an offer', done: 'The farmer can start again somewhere else.' },
      restore: { label: 'Revive the crops', done: 'Green shoots, all along the row.' },
    },
  },
  'deal-explore': {
    title: 'The travelling merchant', intro: 'A merchant has spilled a cart of odd goods.', prop: 'cart', foe: 'raider',
    ways: {
      deal: { label: 'Trade with the merchant', done: 'You are both sure you won.' },
      explore: { label: 'Look for the lost goods', done: 'You bring back all three. The merchant beams.' },
    },
  },
}

/** Pairs where the main way sits on E. In the others it sits on F, which keeps the keys balanced. */
const MAIN_ON_E = new Set(['fight-restore', 'fight-explore', 'explore-deal'])

/** The two ways to solve an encounter, in the order [E, F]. */
export function waysOf({ id, main, second }: Encounter): [Way, Way] {
  const scene = SCENES[id]
  const way = (trait: Trait): Way => ({ trait, ...scene.ways[trait]! })
  const mainFirst = MAIN_ON_E.has(`${main}-${second}`) || MAIN_ON_E.has(`${second}-${main}`)
  return mainFirst ? [way(main), way(second)] : [way(second), way(main)]
}
