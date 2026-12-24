export const TRAITS = ['fight', 'restore', 'explore', 'deal'] as const
export type Trait = (typeof TRAITS)[number]

export const CHARACTERS = ['knight', 'healer'] as const
export type Character = (typeof CHARACTERS)[number]

/** One number per trait, then the constant offset. */
export const DIMENSIONS = TRAITS.length + 1

export const START_BELIEF: Record<Character, readonly number[]> = {
  knight: [0.9, -0.2, 0, 0, 0],
  healer: [-0.4, 0.9, 0.2, 0.1, 0],
}

/** The style each character stands for. */
export const CHARACTER_TRAIT: Record<Character, Trait> = { knight: 'fight', healer: 'restore' }
