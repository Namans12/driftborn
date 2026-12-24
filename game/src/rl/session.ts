import { belief, createLearner, learn, sampleBelief, strongestTrait, type Learner, type Tuning } from './learner.ts'
import { MENU, bestEncounter, encounterById, type Encounter } from './menu.ts'
import { createRng, normal, randomInt, shuffle, type Rng } from './rng.ts'
import { engagementScore, type Outcome } from './score.ts'
import { CHARACTER_TRAIT, DIMENSIONS, type Character, type Trait } from './traits.ts'

export const SESSION_LENGTH = 24
/** In a switch test, the player changes style after this many encounters. */
export const SWITCH_AFTER = 12

export type Mode = 'natural' | 'switch'
/**
 * Who picked an encounter. 'fixed' only looks at the chosen character and 'random' at nothing;
 * they are there to compare the RL against. The player is never told which is which.
 */
export type Source = 'rl' | 'fixed' | 'random'

/** Every four encounters hold these picks, in shuffled order. */
export const BLOCK: readonly Source[] = ['rl', 'rl', 'fixed', 'random']

export interface EncounterRecord {
  index: number
  encounterId: string
  source: Source
  outcome: Outcome
  score: number
  /** Belief after learning from this encounter. */
  belief: number[]
  top: Trait
}

/** Plain data throughout, so it can be saved as JSON and resumed exactly. */
export interface Session {
  character: Character
  mode: Mode
  seed: number
  rng: Rng
  learner: Learner
  /** Who picks each encounter in the current block. */
  block: Source[]
  pending: { encounterId: string; source: Source } | null
  records: EncounterRecord[]
  /** Only set by bots, to try other settings. */
  tuning?: Tuning
}

export function startSession({ character, mode, seed, tuning }: {
  character: Character
  mode: Mode
  seed: number
  tuning?: Tuning
}): Session {
  return {
    character, mode, seed,
    rng: createRng(seed),
    learner: createLearner(character, tuning),
    block: [],
    pending: null,
    records: [],
    ...(tuning && { tuning }),
  }
}

/** The encounter to show now, or null when the session is over. Stays the same until it is recorded. */
export function nextEncounter(session: Session): { encounter: Encounter; source: Source } | null {
  const index = session.records.length
  if (index >= SESSION_LENGTH) return null
  if (!session.pending) {
    const place = index % BLOCK.length
    if (place === 0) session.block = shuffle(session.rng, BLOCK)
    const source = session.block[place]
    session.pending = { encounterId: pick(session, source).id, source }
  }
  return { encounter: encounterById(session.pending.encounterId), source: session.pending.source }
}

function pick(session: Session, source: Source): Encounter {
  const { rng, character, learner, records } = session
  // Never the same encounter twice in a row.
  const candidates = MENU.filter((e) => e.id !== records.at(-1)?.encounterId)
  if (source === 'rl') {
    const z = Array.from({ length: DIMENSIONS }, () => normal(rng))
    return bestEncounter(sampleBelief(learner, z, session.tuning), candidates)
  }
  // The fixed menu rotates through everything built around the character's own trait.
  const pool = source === 'fixed' ? candidates.filter((e) => e.main === CHARACTER_TRAIT[character]) : candidates
  return pool[randomInt(rng, pool.length)]
}

/** The style the RL has settled on, or the player's own character until it has been sure twice in a row. */
export function leaning(character: Character, records: readonly EncounterRecord[]): Trait {
  const [a, b] = records.slice(-2)
  return a && b && a.top === b.top ? a.top : CHARACTER_TRAIT[character]
}

export function recordOutcome(session: Session, outcome: Outcome): EncounterRecord {
  if (!session.pending) throw new Error('No encounter is waiting for an outcome')
  const { encounterId, source } = session.pending
  const encounter = encounterById(encounterId)
  const { wayUsed } = outcome
  if (wayUsed && wayUsed !== encounter.main && wayUsed !== encounter.second) {
    throw new Error(`${encounterId} does not offer ${wayUsed}`)
  }

  const score = engagementScore(outcome)
  const ways = wayUsed && { used: wayUsed, refused: wayUsed === encounter.main ? encounter.second : encounter.main }
  learn(session.learner, encounter.features, score, ways, session.tuning)
  const now = belief(session.learner)
  const record: EncounterRecord = {
    index: session.records.length,
    encounterId, source, outcome, score,
    belief: now,
    top: strongestTrait(now),
  }
  session.records.push(record)
  session.pending = null
  return record
}
