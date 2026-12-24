/**
 * A short talk with someone who has a temper. Each tone pleases one temper and annoys another, and
 * nothing on screen says which: it has to be read from how they speak and how they react.
 */
export type Tone = 'kind' | 'blunt' | 'sly'
export type Temper = 'worried' | 'gruff' | 'playful'
/** How it ended: a good deal, an ordinary one, or none. */
export type Terms = 'good' | 'fair' | 'lost'

export interface Exchange {
  says: string
  kind: string
  blunt: string
  sly: string
}

export interface Talk {
  temper: Temper
  exchanges: readonly [Exchange, Exchange, Exchange]
  /** How it turned out, for each ending. */
  good: string
  fair: string
  lost: string
}

const LIKES: Record<Temper, Tone> = { worried: 'kind', gruff: 'blunt', playful: 'sly' }
const DISLIKES: Record<Temper, Tone> = { worried: 'sly', gruff: 'kind', playful: 'blunt' }

export const START_TRUST = 2
export const MOST_TRUST = 5
const GOOD_TRUST = 4

export const REACTION: Record<Temper, Record<'liked' | 'shrugged' | 'disliked', string>> = {
  worried: { liked: 'Their shoulders drop a little.', shrugged: 'They nod, still unsure.', disliked: 'They pull back and look at the road.' },
  gruff: { liked: 'A grunt. The good kind.', shrugged: 'They wait for you to get to the point.', disliked: 'They roll their eyes.' },
  playful: { liked: 'They grin.', shrugged: 'They tilt their head, waiting for more.', disliked: 'The smile goes stiff.' },
}

export function answerTalk(talk: Talk, exchange: number, trust: number, tone: Tone): {
  trust: number
  reaction: 'liked' | 'shrugged' | 'disliked'
  over: Terms | null
} {
  const reaction = LIKES[talk.temper] === tone ? 'liked' : DISLIKES[talk.temper] === tone ? 'disliked' : 'shrugged'
  const now = trust + { liked: 1, shrugged: 0, disliked: -1 }[reaction]
  const over = now <= 0 ? 'lost' : exchange < talk.exchanges.length - 1 ? null : now >= GOOD_TRUST ? 'good' : 'fair'
  return { trust: now, reaction, over }
}

/** The tone this person likes best. For tests and bots; the player has to work it out. */
export const likedTone = (talk: Talk) => LIKES[talk.temper]

/** A normal time to read a talk and answer: about four words a second, plus a moment to choose. */
export function readingSeconds({ exchanges }: Talk): number {
  const words = exchanges.flatMap((e) => [e.says, e.kind, e.blunt, e.sly]).join(' ').split(/\s+/).length
  return Math.round(words / 4 + 3 * exchanges.length * 0.7)
}
