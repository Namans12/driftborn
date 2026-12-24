// Usage: npm run compare -- [players per kind] [seed]
// Runs the game's RL and the one before it on the same 37 kinds of simulated players.
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import * as learner from '../src/rl/learner.ts'
import { MENU, type Encounter } from '../src/rl/menu.ts'
import { mean } from '../src/rl/results.ts'
import { createRng, normal, randomInt, shuffle, type Rng } from '../src/rl/rng.ts'
import { engagementScore, timeShare, type Outcome } from '../src/rl/score.ts'
import { BLOCK, SESSION_LENGTH, type Source } from '../src/rl/session.ts'
import { CHARACTERS, CHARACTER_TRAIT, type Character } from '../src/rl/traits.ts'
import { KNOWN, type World } from './known.ts'
import * as previous from './previous.ts'
import { UNSEEN } from './unseen.ts'

interface Brain {
  learn(e: Encounter, outcome: Outcome, source: Source): void
  pick(candidates: readonly Encounter[], rng: Rng): Encounter
}
const BRAINS: Record<string, (c: Character) => Brain> = {
  before: (c) => {
    const l = previous.createLearner(c)
    return {
      learn: (e, o) => previous.learn(l, e.features, engagementScore(o),
        o.wayUsed && { used: o.wayUsed, refused: o.wayUsed === e.main ? e.second : e.main }),
      pick: (candidates, rng) => previous.bestEncounter(previous.sampleBelief(l, [1, 2, 3, 4, 5].map(() => normal(rng))), candidates),
    }
  },
  now: (c) => {
    const l = learner.createLearner(c)
    return {
      learn: (e, o, source) => learner.learn(l, e, { ...o, time: timeShare(o) }, source === 'rl'),
      pick: (candidates, rng) => learner.chooseEncounter(l, candidates, rng),
    }
  },
}

/** What the RL is told about time. Nobody knows yet which of these real players are closest to. */
const TIMES: Record<string, (time: number, scene: number, speed: number) => number> = {
  'shows liking': (time) => time,
  'depends on the scene': (_time, scene, speed) => Math.min(1, speed * (0.25 + 0.6 * scene)),
  'always short': () => 0.15,
  'shows dislike': (time) => 1 - time,
}

interface Task { brain: string; time: string; players: number; seed: number }
interface Result { captured: number; variety: number; longestRun: number }

/**
 * Captured is the share of the way from random picks (0%) to always offering
 * what this player would enjoy most right then (100%).
 */
function measure(world: World, { brain, time, players }: Task, seed: number): Result {
  const rng = createRng(seed)
  const got = { rl: [] as number[], fixed: [] as number[], random: [] as number[] }
  const best: number[] = []
  const variety: number[] = []
  const runs: number[] = []
  for (let i = 0; i < players; i++) {
    const character = CHARACTERS[i % CHARACTERS.length]
    const player = world(character, rng)
    const mind = BRAINS[brain](character)
    const [order, own, theirs] = [1, 2, 3].map(() => createRng(randomInt(rng, 2 ** 32)))
    const speed = 0.6 + 0.8 * ((i * 0.618) % 1)
    const recent: Encounter[] = []
    const picks = new Set<string>()
    let block: Source[] = []
    let run = 0
    let longest = 0
    for (let n = 0; n < SESSION_LENGTH; n++) {
      if (n % BLOCK.length === 0) block = shuffle(order, BLOCK)
      const source = block[n % BLOCK.length]
      const open = MENU.filter((e) => e.id !== recent.at(-1)?.id)
      const pool = source === 'fixed' ? open.filter((e) => e.main === CHARACTER_TRAIT[character]) : open
      const e = source === 'rl' ? mind.pick(open, own) : pool[randomInt(order, pool.length)]
      got[source].push(player.expected(e, n, recent))
      if (source === 'rl') {
        picks.add(e.id)
        best.push(Math.max(...open.map((o) => player.expected(o, n, recent))))
      }
      run = e.main === recent.at(-1)?.main ? run + 1 : 1
      longest = Math.max(longest, run)

      const outcome = player.play(e, n, recent, theirs)
      const scene = ((MENU.indexOf(e) * 7919 + n * 104729) % 97) / 97
      const told = outcome.wayUsed ? TIMES[time](timeShare(outcome), scene, speed) : 0
      mind.learn(e, { ...outcome, activeSeconds: 2 * outcome.typicalSeconds * told }, source)
      recent.push(e)
    }
    variety.push(picks.size)
    runs.push(longest)
  }
  const [rl, random, perfect] = [got.rl, got.random, best].map(mean)
  return { captured: (rl - random) / (perfect - random), variety: mean(variety), longestRun: mean(runs) }
}

type Results = Record<'known' | 'unseen', Record<string, Result>>
const runAll = (task: Task): Results => {
  const all = (worlds: Record<string, World>) =>
    Object.fromEntries(Object.entries(worlds).map(([name, world], i) => [name, measure(world, task, task.seed * 1000 + i)]))
  return { known: all(KNOWN), unseen: all(UNSEEN) }
}

if (!isMainThread) {
  parentPort!.postMessage(runAll(workerData as Task))
} else {
  const players = Number(process.argv[2] ?? 200)
  const seed = Number(process.argv[3] ?? 20261224)
  if (!Number.isInteger(players) || players < 20 || !Number.isInteger(seed)) {
    console.error('Players must be a whole number of at least 20, and seed a whole number.')
    process.exit(2)
  }
  const tasks = Object.keys(TIMES).flatMap((time) => Object.keys(BRAINS).map((brain): Task => ({ brain, time, players, seed })))
  const results: Results[] = []
  let next = 0
  const lane = async () => {
    while (next < tasks.length) {
      const i = next++
      results[i] = await new Promise<Results>((resolve, reject) =>
        new Worker(new URL(import.meta.url), { workerData: tasks[i] }).once('message', resolve).once('error', reject))
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 2)) }, lane))

  const percent = (v: number) => `${(100 * v).toFixed(1)}%`.padStart(7)
  const captured = (r: Record<string, Result>) => Object.values(r).map((x) => x.captured)
  const worst = (v: number[]) => mean([...v].sort((a, b) => a - b).slice(0, 5))
  const average = (r: Record<string, Result>, key: keyof Result) => mean(Object.values(r).map((x) => x[key])).toFixed(1)
  console.log(`${players} players of each kind, seed ${seed}. Share of the possible gain captured.\n`)
  console.log(`${''.padEnd(31)}${'18 KNOWN KINDS'.padEnd(20)}19 UNSEEN KINDS`)
  console.log(`${'IF TIME...'.padEnd(23)}${'RL'.padEnd(8)}average  worst 5    average  worst 5`)
  tasks.forEach(({ brain, time }, i) => {
    const [known, unseen] = [captured(results[i].known), captured(results[i].unseen)]
    console.log(`${time.padEnd(23)}${brain.padEnd(8)}${percent(mean(known))}  ${percent(worst(known))}    ${percent(mean(unseen))}  ${percent(worst(unseen))}`)
  })
  const [before, now] = [results[0], results[1]]
  for (const set of ['known', 'unseen'] as const) {
    console.log(`\n${set.toUpperCase().padEnd(28)}before     now    (when time shows liking)`)
    for (const name in now[set]) console.log(`  ${name.padEnd(25)}${percent(before[set][name].captured)} ${percent(now[set][name].captured)}`)
    console.log(`  Different encounters in the RL's 12 picks: ${average(before[set], 'variety')} before, ${average(now[set], 'variety')} now`)
    console.log(`  Longest run with the same main trait: ${average(before[set], 'longestRun')} before, ${average(now[set], 'longestRun')} now`)
  }
}
