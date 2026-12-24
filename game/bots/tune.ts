// Usage: npm run tune -- [rounds] [seed]
//
// Searches for better RL settings in rounds. Each round tries new settings near the best so far, on
// players nobody has met before, and re-tests the old favourites on them too, so a lucky score does
// not survive. The winner is then judged against the current settings on other kinds of players.
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { TUNING, type Tuning } from '../src/rl/learner.ts'
import { mean } from '../src/rl/results.ts'
import { createRng, normal, randomInt, uniform, type Rng } from '../src/rl/rng.ts'
import { JUDGE_ON, TUNE_ON, detection, measure, type Measured } from './worlds.ts'

type Task =
  | { kind: 'world'; name: string; players: number; seed: number; tuning: Tuning }
  | { kind: 'detection'; players: number; seed: number; tuning: Tuning }
type Answer = Measured | { by12: number; switchBy8: number }

const WORLDS = { ...TUNE_ON, ...JUDGE_ON }

if (!isMainThread) {
  parentPort!.on('message', ({ id, task }: { id: number; task: Task }) => {
    const result: Answer = task.kind === 'world'
      ? measure(WORLDS[task.name], task.players, task.seed, task.tuning)
      : detection(task.players, task.seed, task.tuning)
    parentPort!.postMessage({ id, result })
  })
}

/** Low, high, and whether to search in multiples rather than steps. */
const SPACE: Record<keyof Tuning, [low: number, high: number, byFactor: boolean]> = {
  startStrength: [0.2, 8, true],
  ridge: [0.05, 4, true],
  // Not down to 0: a game that never tries anything else cannot find out it was wrong.
  noise: [0.1, 1, false],
  forget: [0.6, 1, false],
  wayUsed: [0, 4, false],
  wayRefused: [0, 5, false],
}
const KEYS = Object.keys(SPACE) as (keyof Tuning)[]

function fromUnit(units: number[]): Tuning {
  return Object.fromEntries(KEYS.map((k, i) => {
    const [low, high, byFactor] = SPACE[k]
    const u = Math.min(1, Math.max(0, units[i]))
    return [k, byFactor ? low * (high / low) ** u : low + (high - low) * u]
  })) as unknown as Tuning
}
function toUnit(t: Tuning): number[] {
  return KEYS.map((k) => {
    const [low, high, byFactor] = SPACE[k]
    return byFactor ? Math.log(t[k] / low) / Math.log(high / low) : (t[k] - low) / (high - low)
  })
}

async function main(): Promise<void> {
  const rounds = Number(process.argv[2] ?? 7)
  const seed = Number(process.argv[3] ?? 20261225)
  const TRIES = 32
  const KEEP = 6
  const started = performance.now()

  // Leaves a few cores free for whatever else the computer is doing.
  const workers = Array.from({ length: Math.max(1, Math.min(Number(process.env.WORKERS ?? 7), availableParallelism() - 3)) }, () =>
    new Worker(new URL(import.meta.url)))
  const waiting = new Map<number, (a: Answer) => void>()
  const queue: { id: number; task: Task }[] = []
  const idle = [...workers]
  let nextId = 0
  const pump = () => {
    while (idle.length && queue.length) idle.pop()!.postMessage(queue.shift()!)
  }
  for (const w of workers) {
    w.on('message', ({ id, result }: { id: number; result: Answer }) => {
      waiting.get(id)!(result)
      waiting.delete(id)
      idle.push(w)
      pump()
    })
    w.on('error', (e) => { console.error(e); process.exit(1) })
  }
  const run = <T extends Answer>(task: Task) => new Promise<T>((resolve) => {
    const id = nextId++
    waiting.set(id, resolve as (a: Answer) => void)
    queue.push({ id, task })
    pump()
  })

  const evaluate = async (tuning: Tuning, players: number, seed: number) => {
    const [found, ...worlds] = await Promise.all([
      run<{ by12: number; switchBy8: number }>({ kind: 'detection', players, seed, tuning }),
      ...Object.keys(TUNE_ON).map((name) => run<Measured>({ kind: 'world', name, players, seed, tuning })),
    ])
    return { tuning, captured: mean(worlds.map((w) => w.captured)), ...found }
  }
  type Tried = Awaited<ReturnType<typeof evaluate>>
  /** Better engagement only counts if the two detection checks do not get worse. */
  const worth = (t: Tried, now: Tried) =>
    t.captured - 2 * Math.max(0, now.by12 - 0.01 - t.by12) - 2 * Math.max(0, now.switchBy8 - 0.01 - t.switchBy8)

  const rng = createRng(seed)
  const show = (t: Tuning) => KEYS.map((k) => `${k} ${t[k].toFixed(2)}`).join('  ')
  const line = (t: Tried) =>
    `captured ${(100 * t.captured).toFixed(1)}%  style by 12: ${(100 * t.by12).toFixed(1)}%  switch by 8: ${(100 * t.switchBy8).toFixed(1)}%`

  let best: Tuning[] = []
  for (let round = 0; round < rounds; round++) {
    const reach = 0.25 * 0.72 ** round
    const nearby = (r: Rng) => fromUnit(toUnit(best[randomInt(r, best.length)]).map((u) => u + reach * normal(r)))
    const fresh = Array.from({ length: TRIES - best.length }, () =>
      round === 0 ? fromUnit(KEYS.map(() => uniform(rng))) : nearby(rng))
    const players = 100 + 30 * round
    const roundSeed = randomInt(rng, 2 ** 32)
    const [now, ...tried] = await Promise.all([TUNING, ...best, ...fresh].map((t) => evaluate(t, players, roundSeed)))
    tried.sort((a, b) => worth(b, now) - worth(a, now))
    best = tried.slice(0, KEEP).map((t) => t.tuning)
    console.log(`Round ${round + 1}\n  current  ${line(now)}\n  best     ${line(tried[0])}\n           ${show(best[0])}`)
  }

  // One long, fair race between the last favourites, on new players.
  const raceSeed = randomInt(rng, 2 ** 32)
  const [now, ...race] = await Promise.all([TUNING, ...best].map((t) => evaluate(t, 700, raceSeed)))
  race.sort((a, b) => worth(b, now) - worth(a, now))
  const winner = race[0]
  console.log(`\nFinal race\n  current  ${line(now)}\n  winner   ${line(winner)}\n           ${show(winner.tuning)}`)

  console.log('\nWhat each change is worth (winner with one setting put back)')
  const undone = await Promise.all(KEYS.map((k) => evaluate({ ...winner.tuning, [k]: TUNING[k] }, 700, raceSeed)))
  undone.forEach((t, i) => console.log(`  ${KEYS[i].padEnd(14)} ${line(t)}`))

  console.log('\nJudged on kinds of players it was not tuned on (share of possible gain captured)')
  const seeds = Array.from({ length: 4 }, () => randomInt(rng, 2 ** 32))
  await Promise.all(Object.keys(JUDGE_ON).map(async (name) => {
    const results = (tuning: Tuning) =>
      Promise.all(seeds.map((seed) => run<Measured>({ kind: 'world', name, players: 400, seed, tuning })))
    const [before, after] = await Promise.all([results(TUNING), results(winner.tuning)])
    const pct = (list: Measured[]) => `${(100 * mean(list.map((m) => m.captured))).toFixed(1)}%`
    const wins = seeds.filter((_, i) => after[i].captured > before[i].captured).length
    console.log(`  ${name.padEnd(27)} ${pct(before)} -> ${pct(after)}   better in ${wins} of ${seeds.length} batches   ` +
      `variety ${mean(before.map((m) => m.variety)).toFixed(1)} -> ${mean(after.map((m) => m.variety)).toFixed(1)} of 12`)
  }))
  console.log(`\n${((performance.now() - started) / 1000).toFixed(0)}s`)
  await Promise.all(workers.map((w) => w.terminate()))
}

if (isMainThread) await main()
