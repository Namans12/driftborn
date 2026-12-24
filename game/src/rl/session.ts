import { belief, chooseEncounter, createLearner, learn, type Learner } from './learner.ts'
import { MENU, TELLINGS, encounterById, type Encounter } from './menu.ts'
import { createRng, randomInt, shuffle, type Rng } from './rng.ts'
import { engagementScore, timeShare, type Outcome } from './score.ts'
import { CHARACTER_TRAIT, type Character, type Trait } from './traits.ts'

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
  /** Which of its scenes was shown. Missing in sessions from before there were several. */
  telling?: number
  source: Source
  outcome: Outcome
  score: number
  /** Belief after learning from this encounter: one number per trait. */
  belief: number[]
  top: Trait
}

/** Plain data throughout, so it can be saved as JSON and resumed exactly. */
export interface Session {
  character: Character
  mode: Mode
  seed: number
  rng: Rng
  /** Who picks each encounter in the current block. */
  block: Source[]
  pending: { encounterId: string; telling?: number; source: Source } | null
  records: EncounterRecord[]
}

export function startSession({ character, mode, seed }: Pick<Session, 'character' | 'mode' | 'seed'>): Session {
  return { character, mode, seed, rng: createRng(seed), block: [], pending: null, records: [] }
}

/** What the RL knows follows from the records, so it is worked out from them and never saved. */
const learners = new WeakMap<Session, { learner: Learner; learned: number }>()
function learnerOf(session: Session): Learner {
  let known = learners.get(session)
  if (!known || known.learned > session.records.length) {
    known = { learner: createLearner(session.character), learned: 0 }
    learners.set(session, known)
  }
  for (; known.learned < session.records.length; known.learned++) {
    const { encounterId, outcome, source } = session.records[known.learned]
    learn(known.learner, encounterById(encounterId), { ...outcome, time: timeShare(outcome) }, source === 'rl')
  }
  return known.learner
}

/** What the RL believes right now: one number per trait. */
export const currentBelief = (session: Session): number[] => belief(learnerOf(session))

/** The encounter to show now, or null when the session is over. Stays the same until it is recorded. */
export function nextEncounter(session: Session): { encounter: Encounter; telling: number; source: Source } | null {
  const index = session.records.length
  if (index >= SESSION_LENGTH) return null
  if (!session.pending) {
    const place = index % BLOCK.length
    if (place === 0) session.block = shuffle(session.rng, BLOCK)
    const source = session.block[place]
    const { id } = pick(session, source)
    session.pending = { encounterId: id, telling: nextTelling(session, id), source }
  }
  const { encounterId, telling = 0, source } = session.pending
  return { encounter: encounterById(encounterId), telling, source }
}

/** Goes through all of an encounter's scenes before repeating one. Sessions start on different ones. */
function nextTelling({ seed, records }: Session, encounterId: string): number {
  const first = Math.floor(seed / 7) + MENU.findIndex((e) => e.id === encounterId)
  return (first + records.filter((r) => r.encounterId === encounterId).length) % TELLINGS
}

function pick(session: Session, source: Source): Encounter {
  const { rng, character, records } = session
  // Never the same encounter twice in a row.
  const candidates = MENU.filter((e) => e.id !== records.at(-1)?.encounterId)
  if (source === 'rl') return chooseEncounter(learnerOf(session), candidates, rng)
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
  const { encounterId, telling, source } = session.pending
  const encounter = encounterById(encounterId)
  const { wayUsed } = outcome
  if (wayUsed && wayUsed !== encounter.main && wayUsed !== encounter.second) {
    throw new Error(`${encounterId} does not offer ${wayUsed}`)
  }

  const record: EncounterRecord = {
    index: session.records.length,
    encounterId, telling, source, outcome,
    score: engagementScore(outcome),
    belief: [], top: encounter.main,
  }
  session.records.push(record)
  record.belief = currentBelief(session)
  record.top = learnerOf(session).favourite
  session.pending = null
  return record
}
