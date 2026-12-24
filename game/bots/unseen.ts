import { MENU, type Encounter } from '../src/rl/menu.ts'
import { normal, randomInt, shuffle, uniform, type Rng } from '../src/rl/rng.ts'
import { CHARACTER_TRAIT, TRAITS, type Character, type Trait } from '../src/rl/traits.ts'
import type { Outcome } from '../src/rl/score.ts'
import type { Player, World } from './known.ts'
import { makeStyle, stopped, walkedPast, type Style } from './players.ts'

/** What this player is about to do with one encounter. Every number is a chance or an average. */
interface Mind {
  stop: number
  /** Chance of the main way, given that they stop. */
  main: number
  finish: (way: Trait) => number
  /** Average time before clamping to 0..1, and its spread. */
  time: (way: Trait) => number
  spread?: number
}
interface Past extends Outcome { e: Encounter }
type Think = (e: Encounter, n: number, past: readonly Past[]) => Mind

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const density = (x: number) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI)
/** Normal distribution function (Abramowitz and Stegun 26.2.17, error below 1e-7). */
const below = (x: number): number => {
  if (x < 0) return 1 - below(-x)
  const t = 1 / (1 + 0.2316419 * x)
  return 1 - density(x) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
}
/** Average of a normal clamped to 0..1. */
const clampedMean = (m: number, s: number) => {
  const a = -m / s, b = (1 - m) / s
  return m * (below(b) - below(a)) + s * (density(a) - density(b)) + 1 - below(b)
}

/** One session's player. Earlier plays are kept by position, so playing step n again never changes step n. */
function player(think: Think): Player {
  const past: Past[] = []
  return {
    play(e, n, _recent, rng) {
      const m = think(e, n, past.slice(0, n))
      const done = (p: Outcome) => { past[n] = { e, ...p }; return p }
      if (uniform(rng) >= m.stop) return done(walkedPast())
      const wayUsed = uniform(rng) < m.main ? e.main : e.second
      const finished = uniform(rng) < clamp01(m.finish(wayUsed))
      const time = clamp01(m.time(wayUsed) + (m.spread ?? 0.25) * normal(rng))
      return done(stopped(wayUsed, finished, time))
    },
    expected(e, n) {
      const m = think(e, n, past.slice(0, n))
      const by = (w: Trait) => 0.5 + 0.3 * clamp01(m.finish(w)) + 0.2 * clampedMean(m.time(w), m.spread ?? 0.25)
      return m.stop * (m.main * by(e.main) + (1 - m.main) * by(e.second))
    },
  }
}

const pickFrom = <T>(rng: Rng, list: readonly T[]) => list[randomInt(rng, list.length)]
const between = (rng: Rng, a: number, b: number) => a + (b - a) * uniform(rng)
const own = (c: Character) => CHARACTER_TRAIT[c]
const other = (c: Character, rng: Rng) => pickFrom(rng, TRAITS.filter((t) => t !== own(c)))
/** Half of these people chose the character that suits them, the rest did not. */
const someone = (c: Character, rng: Rng, clarity = 1) => makeStyle(uniform(rng) < 0.5 ? own(c) : other(c, rng), clarity, rng)
const each = <T>(f: (t: Trait) => T) => Object.fromEntries(TRAITS.map((t) => [t, f(t)])) as Record<Trait, T>

const appeal = (s: Style, e: Encounter) => 0.65 * s[e.main] + 0.35 * s[e.second]
/** Ordinary ways of deciding once stopped, for players whose oddity lies elsewhere. */
const ordinary = (s: Style, e: Encounter) => ({
  main: sigmoid(0.4 + 2 * (s[e.main] - s[e.second])),
  finish: (w: Trait) => 0.75 + 0.15 * s[w],
  time: (w: Trait) => 0.5 + 0.25 * s[w],
})
const seen = (past: readonly Past[], e: Encounter) => past.filter((p) => p.e.id === e.id)

/**
 * 19 more, written by someone else and hidden from the designers. They differ in how they behave, not just in how
 * strongly, so they show whether an RL works beyond the players it was built around.
 */
export const UNSEEN: Record<string, World> = {
  // Loves a few particular encounters for their own sake. Traits say nothing about which.
  'favourite encounters': (_c, rng) => {
    const order = shuffle(rng, MENU), loved = 2 + randomInt(rng, 3)
    const like = new Map(order.map((e, i) => [e.id, (i < loved ? 1.7 : i < 8 ? -0.3 : -1.5) + 0.3 * normal(rng)]))
    const way = new Map(MENU.map((e) => [e.id, between(rng, 0.15, 0.85)]))
    return player((e) => {
      const l = like.get(e.id)!
      return { stop: sigmoid(l), main: way.get(e.id)!, finish: () => 0.72 + 0.1 * l, time: () => 0.5 + 0.12 * l }
    })
  },
  // Happy with anything except one trait, which they walk past and never use as a way.
  'dislikes one trait': (_c, rng) => {
    const hated = pickFrom(rng, TRAITS), s = each((t) => t === hated ? -1.2 : 0.35 + 0.15 * normal(rng))
    return player((e) => ({
      ...ordinary(s, e),
      stop: e.main === hated ? 0.22 : e.second === hated ? 0.62 : sigmoid(1 + s[e.main]),
      main: e.main === hated ? 0.05 : e.second === hated ? 0.95 : 0.6,
    }))
  },
  // Goes to look at whatever they have not seen yet. Mild taste underneath.
  'curious for the new': (c, rng) => {
    const s = someone(c, rng, 0.5), pull = between(rng, 1.4, 2.4)
    return player((e, _n, past) => {
      const times = seen(past, e).length
      return { ...ordinary(s, e), stop: sigmoid(-1.1 + pull * (times === 0 ? 1 : times === 1 ? 0.35 : 0) + 1.2 * appeal(s, e)) }
    })
  },
  // Wants every encounter solved, ideally both ways, then is done with it. Failed ones pull them back.
  'completionist': (_c, rng) => {
    const s = each(() => 0.3 * normal(rng)), care = between(rng, 0.45, 0.75)
    return player((e, _n, past) => {
      const solved = new Set(seen(past, e).filter((p) => p.finished).map((p) => p.wayUsed))
      const tried = seen(past, e).some((p) => p.wayUsed)
      const left = 2 - solved.size
      return {
        ...ordinary(s, e),
        stop: left === 0 ? 0.12 : left === 1 ? care : tried ? 0.92 : 0.85,
        main: left === 1 ? (solved.has(e.main) ? 0.1 : 0.9) : 0.7,
        finish: () => 0.86,
      }
    })
  },
  // Same taste throughout, but energy runs out: fewer stops, less finishing, less time.
  'tires over the session': (c, rng) => {
    const s = someone(c, rng), from = between(rng, 6, 14), depth = between(rng, 1.2, 2.4)
    return player((e, n) => {
      const tired = sigmoid((n - from) / 2.5), base = ordinary(s, e)
      return {
        stop: sigmoid(1 + 2 * appeal(s, e) - depth * tired), main: base.main,
        finish: (w) => base.finish(w) - 0.25 * tired, time: (w) => base.time(w) - 0.25 * tired,
      }
    })
  },
  // Two moods that come and go in stretches of three to eight encounters.
  'moods come and go': (c, rng) => {
    const first = pickFrom(rng, [own(c), other(c, rng)]), second = pickFrom(rng, TRAITS.filter((t) => t !== first))
    const moods = [makeStyle(first, 1, rng), makeStyle(second, 1, rng)], at: number[] = []
    for (let mood = 0; at.length < 24; mood = 1 - mood) at.push(...Array(3 + randomInt(rng, 6)).fill(mood))
    return player((e, n) => { const s = moods[at[n]]; return { ...ordinary(s, e), stop: sigmoid(0.4 + 2 * appeal(s, e)) } })
  },
  // Stops for everything and takes their time at first, then hurries and only keeps to what they like.
  'eager then rushing': (c, rng) => {
    const s = someone(c, rng), turn = 6 + randomInt(rng, 7)
    return player((e, n) => {
      const base = ordinary(s, e)
      if (n < turn) return { ...base, stop: 0.93, main: 0.6, time: () => 0.65 }
      return { stop: sigmoid(-0.3 + 2.2 * appeal(s, e)), main: base.main, finish: (w) => base.finish(w) - 0.1, time: () => 0.2, spread: 0.12 }
    })
  },
  // Each person has their own reading pace. Dull encounters take them longer, if anything.
  'slow readers': (c, rng) => {
    const s = someone(c, rng), pace = between(rng, 0.45, 0.95)
    return player((e) => ({
      ...ordinary(s, e), stop: sigmoid(0.4 + 2 * appeal(s, e)), finish: () => 0.8, time: (w) => pace - 0.12 * s[w], spread: 0.18,
    }))
  },
  // Clear taste in what to stop for. The way they use is a coin toss.
  'picks ways at random': (c, rng) => {
    const s = someone(c, rng)
    return player((e) => ({ ...ordinary(s, e), stop: sigmoid(0.3 + 2.2 * appeal(s, e)), main: 0.5 }))
  },
  // Likes a pairing in either order, which neither of its halves gives them alone.
  'likes the pairing': (_c, rng) => {
    const [a, b, c, d] = shuffle(rng, TRAITS), key = (x: Trait, y: Trait) => [x, y].sort().join()
    const best = key(a, b), next = key(c, d), flat = each(() => 0.15 * normal(rng))
    return player((e) => {
      const k = key(e.main, e.second), like = k === best ? 1 : k === next ? 0.3 : -0.45
      return { stop: sigmoid(0.2 + 2 * like + appeal(flat, e)), main: 0.55, finish: () => 0.75 + 0.15 * like, time: () => 0.5 + 0.2 * like }
    })
  },
  // A plain yes or no: over the line they nearly always stop, under it nearly never.
  'all or nothing': (c, rng) => {
    const s = someone(c, rng, 0.8), ranked = MENU.map((e) => appeal(s, e)).sort((x, y) => y - x)
    const line = ranked[2 + randomInt(rng, 4)]
    return player((e) => ({
      stop: appeal(s, e) >= line ? 0.93 : 0.08, main: s[e.main] >= s[e.second] ? 0.95 : 0.05, finish: () => 0.8, time: () => 0.5,
    }))
  },
  // Plays the part they chose out of duty, briskly, until their own taste takes over.
  'dutiful at first': (c, rng) => {
    const s = makeStyle(other(c, rng), 1, rng), until = between(rng, 4, 10), role = own(c)
    return player((e, n) => {
      const duty = sigmoid((until - n) / 0.8), mine = ordinary(s, e), mix = (x: number, y: number) => duty * x + (1 - duty) * y
      const fits = e.main === role ? 1 : e.second === role ? 0.5 : 0
      return {
        stop: mix(0.3 + 0.5 * fits, sigmoid(0.4 + 2 * appeal(s, e))),
        main: mix(e.main === role ? 0.95 : e.second === role ? 0.1 : 0.6, mine.main),
        finish: (w) => mix(0.75, mine.finish(w)), time: (w) => mix(0.3, mine.time(w)),
      }
    })
  },
  // Loses interest after a few stops in a row and needs to walk on. More of the same loses them sooner.
  'short attention': (c, rng) => {
    const s = someone(c, rng), span = 2 + randomInt(rng, 2)
    return player((e, _n, past) => {
      let streak = 0
      while (streak < past.length && past[past.length - 1 - streak].wayUsed) streak++
      const last = past.at(-1), again = last?.wayUsed && last.e.main === e.main ? 1 : 0
      const base = ordinary(s, e)
      return { ...base, stop: sigmoid(1 + 1.8 * appeal(s, e) - (streak >= span ? 1.6 : 0) - 1.1 * again), time: (w) => base.time(w) - 0.05 * Math.min(4, streak) }
    })
  },
  // Taste matters a little. What went wrong lately matters more, and they are not equally good at everything.
  'avoids failing': (c, rng) => {
    const s = someone(c, rng, 0.5), skill = each(() => between(rng, 0.35, 0.95))
    return player((e, _n, past) => {
      const trust = (t: Trait) => past.reduce((sum, p, i) => p.wayUsed !== t ? sum : sum + 0.85 ** (past.length - 1 - i) * (p.finished ? 0.4 : -1.2), 0)
      const a = Math.max(-2, Math.min(1.2, trust(e.main))), b = Math.max(-2, Math.min(1.2, trust(e.second)))
      return {
        stop: sigmoid(0.6 + 1.2 * appeal(s, e) + 0.6 * Math.max(a, b) + 0.4 * Math.min(a, b)), main: sigmoid(0.3 + 1.2 * (a - b) + (s[e.main] - s[e.second])),
        finish: (w) => skill[w], time: () => 0.5,
      }
    })
  },
  // Starts open-minded and grows fond of whatever has gone well so far.
  'grows into habits': (_c, rng) => {
    const s = each(() => 0.3 * normal(rng)), gain = between(rng, 0.25, 0.45)
    return player((e, _n, past) => {
      const fond = each((t) => s[t] - 0.35 + gain * Math.min(4, past.filter((p) => p.wayUsed === t && p.finished).length))
      return { ...ordinary(fond, e), stop: sigmoid(0.3 + 1.6 * appeal(fond, e)) }
    })
  },
  // Goes by the less obvious way in, and barely notices what the encounter is mainly about.
  'looks for the clever way': (c, rng) => {
    const s = someone(c, rng)
    return player((e) => ({
      ...ordinary(s, e), stop: sigmoid(0.3 + 2 * (0.15 * s[e.main] + 0.85 * s[e.second])), main: sigmoid(-1 + 1.2 * (s[e.main] - s[e.second])),
    }))
  },
  // Has a favourite until they have had enough of it, then moves on to the next, and so on.
  'has enough and moves on': (c, rng) => {
    const first = pickFrom(rng, [own(c), other(c, rng)]), order = [first, ...shuffle(rng, TRAITS.filter((t) => t !== first))]
    const enough = 3 + randomInt(rng, 3)
    return player((e, _n, past) => {
      const had = each((t) => past.filter((p) => p.wayUsed === t).length)
      const now = order.find((t) => had[t] < enough)
      const s = each((t) => t === now ? 0.9 : had[t] >= enough ? -0.7 : -0.1)
      return { ...ordinary(s, e), stop: sigmoid(0.4 + 2 * appeal(s, e)) }
    })
  },
  // Wants a rhythm: something lively after something calm, and the other way round.
  'wants a rhythm': (c, rng) => {
    const lively = uniform(rng) < 0.5 ? ['fight', 'explore'] : ['fight', 'deal'], s = someone(c, rng, 0.8)
    const isLively = (t: Trait) => lively.includes(t)
    return player((e, _n, past) => {
      const last = past.findLast((p) => p.wayUsed)
      const change = !last ? 0 : isLively(last.wayUsed!) !== isLively(e.main) ? 1 : -1
      return { ...ordinary(s, e), stop: sigmoid(0.3 + 0.7 * change + 1.6 * appeal(s, e)) }
    })
  },
  // On a phone with other things going on: misses some, abandons some, and time is mostly noise.
  'half paying attention': (c, rng) => {
    const s = someone(c, rng), away = between(rng, 0.15, 0.35)
    return player((e) => {
      const base = ordinary(s, e)
      return { stop: (1 - away) * sigmoid(0.6 + 2 * appeal(s, e)), main: 0.1 + 0.8 * base.main, finish: (w) => (1 - away) * base.finish(w), time: () => 0.5, spread: 0.5 }
    })
  },
}
