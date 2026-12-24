export const TRAITS = ['fight', 'restore', 'explore', 'deal'] as const
export type Trait = (typeof TRAITS)[number]

export const CHARACTERS = ['knight', 'healer'] as const
export type Character = (typeof CHARACTERS)[number]

/** The style each character stands for. */
export const CHARACTER_TRAIT: Record<Character, Trait> = { knight: 'fight', healer: 'restore' }
