import { makeStyle, playEncounter } from '../bots/players.ts'
import { RULES, type SavedSession } from '../src/play/save.ts'
import { createRng } from '../src/rl/rng.ts'
import { SWITCH_AFTER, nextEncounter, recordOutcome, startSession, type Mode } from '../src/rl/session.ts'
import type { Character, Trait } from '../src/rl/traits.ts'

/** A finished session played by a bot, as the game would save it. */
export function botSession(seed: number, options: {
  character?: Character; mode?: Mode; likes?: Trait | null; then?: Trait; clarity?: number
} = {}): SavedSession {
  const { character = 'knight', mode = 'natural', likes = 'restore', then, clarity = 1 } = options
  const session = startSession({ character, mode, seed })
  const rng = createRng(seed + 1)
  const before = makeStyle(likes, clarity, rng)
  const after = then ? makeStyle(then, clarity, rng) : before
  for (let next = nextEncounter(session); next; next = nextEncounter(session)) {
    const outcome = playEncounter(session.records.length < SWITCH_AFTER ? before : after, next.encounter, rng)
    recordOutcome(session, { ...outcome, liked: outcome.wayUsed !== null && outcome.finished })
  }
  return { id: `bot-${seed}`, startedAt: new Date(Date.UTC(2026, 11, 24, 12, seed)).toISOString(), panelSeen: false, rules: RULES, session }
}
