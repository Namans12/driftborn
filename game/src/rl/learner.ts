import type { Encounter } from './menu.ts'
import { randomInt, type Rng } from './rng.ts'
import { CHARACTER_TRAIT, TRAITS, type Character, type Trait } from './traits.ts'

/**
 * What the game believes about one player. It keeps several weighted guesses about who they are.
 * After every encounter each guess is updated by what the player did, guesses that predicted it badly
 * lose weight, and a few new ones are added in case their taste has just changed.
 *
 * It was the best of seven designs on simulated players its author never saw. See "Choosing the RL" in the spec.
 */
export interface Learner {
  guesses: Guess[]
  /** How often each encounter came up lately, fading with every encounter since. */
  seen: Record<string, number>
  /** How much of what came up lately had each trait as its main one, from 0 to 1. */
  mix: number[]
  /** Encounters the RL itself has offered. */
  offered: string[]
  /** The trait it currently names as the favourite. */
  favourite: Trait
}

/** A bell curve over the numbers below, and how likely this guess is next to the others. */
interface Guess {
  /** Which of SETTINGS.kinds this guess takes the player for. */
  kind: number
  weight: number
  mean: number[]
  covariance: number[][]
}

// What a guess holds: liking for each of the 4 traits, then these.
/** How readily they stop for anything at all. */
const STOP = 4
/** How much it puts them off to meet the same encounter again, or the same main trait. */
const SAME = 5
const ALIKE = 6
/** How long they usually take. */
const PACE = 7
/** Four habits: ways they fall back on without liking them more. */
const HABIT = 8
/** How reliably they finish. */
const FINISH = 12
const SIZE = 13

/** What the learner is told about an encounter. Time is a share of twice the normal time. */
export interface Seen {
  wayUsed: Trait | null
  finished: boolean
  time: number
}

/** Each pair is [starting guess, how unsure that is]. A liking of 1 is a clear lean. */
export const SETTINGS = {
  /** Before anything happens: a clear favourite, or (with this chance) none. */
  favourite: 2, others: -0.6, likingUnsure: 0.7, noFavourite: 0.2,
  /** Extra chance that the favourite is the one their character stands for. */
  character: 0.12,
  stop: [0.7, 0.7], same: [0.55, 0.7], alike: [0.4, 0.9], pace: [0.5, 0.1], finish: [1, 0.5],
  /** How fast it forgets that an encounter, or a main trait, came up. */
  seenFades: 0.83, mixFades: 0.7,
  /** How much liking shows in finishing, and how noisy time is. */
  finishByLiking: 0.5, timeNoise: 0.27,
  /** Pull toward the main way, whoever the player is. */
  mainWay: 0.4,
  /**
   * Kinds of player. For most, time says nothing about liking, because here it mostly depends on the scene.
   * For some, the way they use is habit more than taste.
   */
  kinds: [
    { share: 0.24, wayByLiking: 1, habit: 0.4, timeByLiking: 0.12 },
    { share: 0.16, wayByLiking: 0.3, habit: 2, timeByLiking: 0.12 },
    { share: 0.6, wayByLiking: 1, habit: 0.4, timeByLiking: 0 },
  ],
  /** Chance per encounter that their taste has just changed. */
  change: 0.045,
  guesses: 15,
  /** Small bonus for an encounter the RL has not offered yet. */
  fresh: 0.035,
  /** How far ahead a new favourite must be before it takes over. */
  margin: 0.8,
}

const S = SETTINGS
const index = (t: Trait) => TRAITS.indexOf(t)
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
/** Average of sigmoid(x) when x is uncertain. */
const averageSigmoid = (mean: number, variance: number) => sigmoid(mean / Math.sqrt(1 + (Math.PI / 8) * variance))

/** A weighted sum of a few of a guess's numbers, as [which number, weight] pairs. */
type Sum = readonly (readonly [number, number])[]
const total = (values: readonly number[], sum: Sum) => {
  let out = 0
  for (let k = 0; k < sum.length; k++) out += values[sum[k][0]] * sum[k][1]
  return out
}
const variance = ({ covariance }: Guess, sum: Sum) => {
  let out = 0
  for (const [i, weight] of sum) out += weight * total(covariance[i], sum)
  return out
}

/** What makes a player stop for this encounter. */
const appeal = ({ seen, mix }: Learner, e: Encounter): Sum => {
  const [main, second] = [index(e.main), index(e.second)]
  return [[main, e.features[main]], [second, e.features[second]], [STOP, 1], [SAME, -(seen[e.id] ?? 0)], [ALIKE, -mix[main]]]
}
/** What makes them use its main way rather than the second one. */
const wayChoice = (e: Encounter, kind: number): Sum => {
  const [main, second, by] = [index(e.main), index(e.second), S.kinds[kind].wayByLiking]
  return [[main, by], [second, -by], [HABIT + main, 1], [HABIT + second, -1]]
}

/** Likings to start from: each trait as the one clear favourite, or none. */
const TASTES = [
  ...TRAITS.map((favourite) => ({ favourite, share: (1 - S.noFavourite) / 4, likings: TRAITS.map((t) => (t === favourite ? S.favourite : S.others)) })),
  { favourite: null, share: S.noFavourite, likings: TRAITS.map(() => 0) },
]

export function createLearner(character: Character): Learner {
  const own = CHARACTER_TRAIT[character]
  const guesses = S.kinds.flatMap(({ share, habit }, kind) => {
    const unsure = [
      ...TRAITS.map(() => S.likingUnsure), S.stop[1], S.same[1], S.alike[1], S.pace[1], ...TRAITS.map(() => habit), S.finish[1],
    ]
    return TASTES.map((taste): Guess => ({
      kind,
      weight: share * ((1 - S.character) * taste.share + (taste.favourite === own ? S.character : 0)),
      mean: [...taste.likings, S.stop[0], S.same[0], S.alike[0], S.pace[0], 0, 0, 0, 0, S.finish[0]],
      covariance: unsure.map((v, i) => unsure.map((_, j) => (i === j ? v * v : 0))),
    }))
  })
  return { guesses, seen: {}, mix: TRAITS.map(() => 0), offered: [], favourite: own }
}

/** How an observation moves a guess along one direction, and how likely the guess thought it was. */
interface Evidence { shift: number; shrink: number; likelihood: number }

/** A yes or no, more likely yes the higher the sum. The best fit is found with a few Newton steps. */
const yesOrNo = (yes: boolean, extra = 0) => (mean: number, spread: number): Evidence => {
  const target = yes ? 1 : 0
  let shift = 0
  for (let i = 0; i < 8; i++) {
    const p = sigmoid(mean + extra + shift * spread)
    const move = (shift - (target - p)) / (1 + spread * p * (1 - p))
    shift -= move
    if (Math.abs(move) < 1e-4) break
  }
  const p = sigmoid(mean + extra + shift * spread)
  const curve = p * (1 - p)
  const before = averageSigmoid(mean + extra, spread)
  return { shift, shrink: curve / (1 + curve * spread), likelihood: Math.max(1e-6, yes ? before : 1 - before) }
}

/** A measured amount, equal to the sum plus noise. */
const amount = (value: number, noise: number) => (mean: number, spread: number): Evidence => {
  const all = spread + noise * noise
  const miss = value - mean
  return { shift: miss / all, shrink: 1 / all, likelihood: Math.exp((-0.5 * miss * miss) / all) / Math.sqrt(all) }
}

function update(guess: Guess, sum: Sum, evidence: (mean: number, spread: number) => Evidence): void {
  const { mean, covariance } = guess
  const link = covariance.map((row) => total(row, sum))
  const { shift, shrink, likelihood } = evidence(total(mean, sum), total(link, sum))
  for (let i = 0; i < SIZE; i++) {
    if (link[i] === 0) continue
    mean[i] += link[i] * shift
    const row = covariance[i]
    const by = link[i] * shrink
    for (let j = 0; j < SIZE; j++) row[j] -= by * link[j]
  }
  guess.weight *= likelihood
}

/** Adds guesses that the player's taste has just changed. Everything but their likings carries over. */
function allowForChange(learner: Learner): void {
  const added: Guess[] = []
  S.kinds.forEach((_, kind) => {
    const group = learner.guesses.filter((g) => g.kind === kind)
    const weight = group.reduce((sum, g) => sum + g.weight, 0)
    if (weight < 0.01) return
    // One bell curve in place of the whole group's.
    const mean = new Array<number>(SIZE).fill(0)
    const covariance = mean.map(() => new Array<number>(SIZE).fill(0))
    for (const g of group) for (let i = STOP; i < SIZE; i++) mean[i] += (g.weight / weight) * g.mean[i]
    for (const g of group) {
      const share = g.weight / weight
      if (share < 0.01) continue
      for (let i = STOP; i < SIZE; i++) {
        const [row, own, off] = [covariance[i], g.covariance[i], g.mean[i] - mean[i]]
        for (let j = STOP; j < SIZE; j++) row[j] += share * (own[j] + off * (g.mean[j] - mean[j]))
      }
    }
    TRAITS.forEach((_t, i) => { covariance[i][i] = S.likingUnsure ** 2 })

    for (const g of group) g.weight *= 1 - S.change
    for (const { share, likings } of TASTES) {
      added.push({
        kind, weight: weight * S.change * share,
        mean: [...likings, ...mean.slice(STOP)], covariance: covariance.map((row) => [...row]),
      })
    }
  })
  learner.guesses.push(...added)
}

export function learn(learner: Learner, e: Encounter, { wayUsed, finished, time }: Seen, offeredByRl: boolean): void {
  if (Object.keys(learner.seen).length) allowForChange(learner)
  const stopping = appeal(learner, e)
  for (const g of learner.guesses) {
    update(g, stopping, yesOrNo(wayUsed !== null))
    if (!wayUsed) continue
    update(g, wayChoice(e, g.kind), yesOrNo(wayUsed === e.main, S.mainWay))
    update(g, [[index(wayUsed), S.finishByLiking], [FINISH, 1]], yesOrNo(finished))
    update(g, [[index(wayUsed), S.kinds[g.kind].timeByLiking], [PACE, 1]], amount(time, S.timeNoise))
  }
  const kept = learner.guesses.sort((a, b) => b.weight - a.weight).slice(0, S.guesses)
  const weight = kept.reduce((sum, g) => sum + g.weight, 0)
  for (const g of kept) g.weight /= weight
  learner.guesses = kept

  for (const id in learner.seen) learner.seen[id] *= S.seenFades
  learner.seen[e.id] = (learner.seen[e.id] ?? 0) + 1
  learner.mix = learner.mix.map((v, i) => v * S.mixFades + (TRAITS[i] === e.main ? 1 - S.mixFades : 0))
  if (offeredByRl && !learner.offered.includes(e.id)) learner.offered.push(e.id)

  const lead = averageLikings(learner).map((v, i) => v + (TRAITS[i] === learner.favourite ? S.margin : 0))
  learner.favourite = TRAITS[lead.indexOf(Math.max(...lead))]
}

/** The engagement score this guess expects from an encounter. */
function expectedScore(learner: Learner, g: Guess, e: Encounter): number {
  const stopping = appeal(learner, e)
  const main = sigmoid(total(g.mean, wayChoice(e, g.kind)) + S.mainWay)
  const liking = main * g.mean[index(e.main)] + (1 - main) * g.mean[index(e.second)]
  const finishes = sigmoid(g.mean[FINISH] + S.finishByLiking * liking)
  const time = g.mean[PACE] + S.kinds[g.kind].timeByLiking * liking
  return averageSigmoid(total(g.mean, stopping), variance(g, stopping)) * (0.5 + 0.3 * finishes + 0.2 * time)
}

/**
 * The candidate with the highest expected score. Ties are broken at random. It takes no other
 * chances: half of all encounters come from the fixed menu and random picks, and those already show it things it
 * would not have tried.
 */
export function chooseEncounter(learner: Learner, candidates: readonly Encounter[], rng: Rng): Encounter {
  const scores = candidates.map((e) =>
    learner.guesses.reduce((sum, g) => sum + g.weight * expectedScore(learner, g, e), learner.offered.includes(e.id) ? 0 : S.fresh))
  // Several often look equally good early on. Without this, every knight would start with the same one.
  const best = Math.max(...scores) - 1e-9
  const equal = candidates.filter((_, i) => scores[i] >= best)
  return equal[randomInt(rng, equal.length)]
}

const averageLikings = ({ guesses }: Learner) =>
  TRAITS.map((_, i) => guesses.reduce((sum, g) => sum + g.weight * g.mean[i], 0))

/** How much the player seems to like each trait. About 1 is a clear favourite, below 0 a dislike. */
export function belief(learner: Learner): number[] {
  return averageLikings(learner).map((v) => v / S.favourite)
}
