import { engagementGain, mean, meanWithRange, switchNoticedAfter, type Range } from '../src/rl/results.ts'
import { createRng, randomInt, type Rng } from '../src/rl/rng.ts'
import {
  SWITCH_AFTER, nextEncounter, recordOutcome, startSession, type Session, type Source,
} from '../src/rl/session.ts'
import { CHARACTERS, CHARACTER_TRAIT, TRAITS, type Character, type Trait } from '../src/rl/traits.ts'
import { makeStyle, playEncounter, type Style } from './players.ts'

export interface Check {
  name: string
  result: string
  bar: string
  pass: boolean
}

/** RL picks against another source's picks within the same sessions, as with human players. */
export interface Comparison {
  players: string
  over: Exclude<Source, 'rl'>
  gain: Range
  /** Sessions needed to detect this gain, with 80% power at the usual 5% level. */
  sessionsNeeded: number
}

export interface Report {
  runs: number
  checks: Check[]
  comparisons: Comparison[]
  weakPreferences: { topTraitBy12: number; gain: Range }
  switchMedian: number | null
  switchNeverNoticed: number
}

interface Player {
  character: Character
  favourite: Trait | null
  before: Style
  after: Style
  seed: number
}

function simulate(p: Player): Session {
  const session = startSession({ character: p.character, mode: 'natural', seed: p.seed })
  // The player's own randomness is separate from the game's.
  const rng = createRng(p.seed ^ 0x5bd1e995)
  for (let next = nextEncounter(session); next; next = nextEncounter(session)) {
    const style = session.records.length < SWITCH_AFTER ? p.before : p.after
    recordOutcome(session, playEncounter(style, next.encounter, rng))
  }
  return session
}

const newSeed = (rng: Rng) => randomInt(rng, 2 ** 32)
const share = (values: boolean[]) => values.filter(Boolean).length / values.length
const gains = (sessions: Session[], over: Exclude<Source, 'rl'> = 'random') =>
  sessions.map((s) => engagementGain(s.records, over)!)
const percent = (x: number) => `${(100 * x).toFixed(1)}%`
export const signed = (x: number) => (x >= 0 ? '+' : '') + x.toFixed(3)
export const range = (r: Range) => `${signed(r.mean)} (${signed(r.low)} to ${signed(r.high)})`

export function runChecks(runs: number, seed: number): Report {
  const rng = createRng(seed)

  const players = (favouriteFor: (c: Character) => Trait | null, clarity = 1): Player[] =>
    Array.from({ length: runs }, (_, i) => {
      const character = CHARACTERS[i % CHARACTERS.length]
      const favourite = favouriteFor(character)
      const style = makeStyle(favourite, clarity, rng)
      return { character, favourite, before: style, after: style, seed: newSeed(rng) }
    })
  const anotherTrait = (c: Character) => {
    const others = TRAITS.filter((t) => t !== CHARACTER_TRAIT[c])
    return others[randomInt(rng, others.length)]
  }
  const otherCharacter = (c: Character) => CHARACTERS.find((o) => o !== c)!

  const matched = players((c) => CHARACTER_TRAIT[c])
  const mismatched = players(anotherTrait)
  const indifferent = players(() => null)
  const weak = players(anotherTrait, 0.5)
  // Start out true to the character, then play like the other one.
  const switchers = players((c) => CHARACTER_TRAIT[c]).map((p) => {
    const favourite = CHARACTER_TRAIT[otherCharacter(p.character)]
    return { ...p, favourite, after: makeStyle(favourite, 1, rng) }
  })

  const rlMatched = matched.map(simulate)
  const rlMismatched = mismatched.map(simulate)
  const rlIndifferent = indifferent.map(simulate)
  const rlWeak = weak.map(simulate)
  const rlSwitchers = switchers.map(simulate)

  const topIsRight = (sessions: Session[], ps: Player[], encounters: number) =>
    share(sessions.map((s, i) => s.records[encounters - 1].top === ps[i].favourite))

  const by12 = topIsRight(rlMismatched, mismatched, 12)
  const switched = topIsRight(rlSwitchers, switchers, SWITCH_AFTER + 8)
  const gain = meanWithRange(gains(rlMismatched), seed)!
  const noGain = meanWithRange(gains(rlIndifferent), seed)!

  const checks: Check[] = [
    { name: 'Correct top trait by encounter 12', result: percent(by12), bar: 'at least 80%', pass: by12 >= 0.8 },
    { name: 'Switch noticed within 8 encounters', result: percent(switched), bar: 'at least 60%', pass: switched >= 0.6 },
    { name: 'Engagement gain over random', result: range(gain), bar: 'whole range above 0', pass: gain.low > 0 },
    { name: 'Gain when player has no preference', result: range(noGain), bar: 'range includes 0', pass: noGain.low <= 0 && noGain.high >= 0 },
  ]

  const compare = (name: string, sessions: Session[]): Comparison[] =>
    (['random', 'fixed'] as const).map((over) => {
      const values = gains(sessions, over)
      const average = mean(values)
      const variance = mean(values.map((v) => (v - average) ** 2))
      return {
        players: name, over, gain: meanWithRange(values, seed)!,
        sessionsNeeded: Math.ceil(((1.96 + 0.84) ** 2 * variance) / average ** 2),
      }
    })

  const noticed = rlSwitchers
    .map((s, i) => switchNoticedAfter(s.records, switchers[i].favourite!))
  const found = noticed.filter((n) => n !== null).sort((a, b) => a - b)

  return {
    runs, checks,
    comparisons: [
      ...compare('Play like their character', rlMatched),
      ...compare('Play differently from it', rlMismatched),
      ...compare('Switch halfway', rlSwitchers),
    ],
    weakPreferences: {
      topTraitBy12: topIsRight(rlWeak, weak, 12),
      gain: meanWithRange(gains(rlWeak), seed)!,
    },
    switchMedian: found.length ? found[Math.floor(found.length / 2)] : null,
    switchNeverNoticed: 1 - found.length / noticed.length,
  }
}
