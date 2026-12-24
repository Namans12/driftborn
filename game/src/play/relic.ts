import { encounterById } from '../rl/menu.ts'
import { createRng, randomInt, uniform, type Rng } from '../rl/rng.ts'
import { leaning, type EncounterRecord, type Session } from '../rl/session.ts'
import { CHARACTER_TRAIT, type Trait } from '../rl/traits.ts'
import { SCENES, STYLE_NAME } from './content.ts'
import { LAP_NAMES, PLACES, spotFor } from './road.ts'

/** Side of the square a relic is drawn on, in pixels. */
export const RELIC_SIZE = 20
/** Outline, metal, light, dark, gem and engraving. A dot is empty. */
const INKS = ['o', 'm', 'l', 'd', 'g', 'e'] as const
type Ink = (typeof INKS)[number]

/** Kept whole, so a relic never changes even if the way they are made does. */
export interface Relic {
  seed: number
  name: string
  line: string
  colors: Record<Ink, string>
  art: string[]
}

/** The encounter a relic remembers, and why that one. */
export interface Moment {
  why: 'turned' | 'only time' | 'best' | 'unfinished'
  record: EncounterRecord
}

/** What the player did, to follow "You". */
const DEEDS: Record<string, Partial<Record<Trait, string>>> = {
  'fight-restore': { fight: 'drove the raiders from the burning watchtower', restore: 'put out the watchtower fire' },
  'fight-explore': { fight: 'scattered the bandits from their camp', explore: 'slipped out of the bandit camp with all they had stolen' },
  'fight-deal': { fight: 'cleared the thugs off the toll bridge', deal: 'talked your way over the toll bridge' },
  'restore-fight': { restore: 'tended the wounded wolf', fight: "broke the wounded wolf's pack" },
  'restore-explore': { restore: 'made the poisoned well run clear', explore: 'found out who poisoned the well' },
  'restore-deal': { restore: 'got the fallen mule back on its feet', deal: "bought the fallen mule's load at a fair price" },
  'explore-fight': { explore: 'brushed three old names clean at the open crypt', fight: 'silenced what guarded the open crypt' },
  'explore-restore': { explore: 'found every piece of the broken statue', restore: 'stood the broken statue up again' },
  'explore-deal': { explore: 'dug up what the hermit had hidden', deal: "bought the hermit's map" },
  'deal-fight': { deal: 'shook hands with the smuggler', fight: "chased off the smuggler's crew" },
  'deal-restore': { deal: 'bought the dying field', restore: 'brought the dying field back to life' },
  'deal-explore': { deal: 'out-traded the travelling merchant', explore: "found all of the merchant's lost goods" },
}
const DID: Record<Trait, string> = {
  fight: 'fought', restore: 'healed or mended anything', explore: 'went searching', deal: 'made a deal',
}

/** The most telling encounter of a session, or null if the player walked past everything. */
export function notableMoment({ character, records }: Session): Moment | null {
  const finished = records.filter((r) => r.outcome.finished)
  const best = (list: EncounterRecord[]) =>
    list.reduce<EncounterRecord | null>((top, r) => (!top || r.score >= top.score ? r : top), null)

  // The last time the road changed its mind, if something the player finished settled it.
  for (let i = records.length; i > 0; i--) {
    const now = leaning(character, records.slice(0, i))
    if (now === leaning(character, records.slice(0, i - 1))) continue
    const record = records[i - 1]
    if (record.outcome.finished && record.outcome.wayUsed === now) return { why: 'turned', record }
    break
  }

  const once = finished.filter((r) => records.filter((o) => o.outcome.wayUsed === r.outcome.wayUsed).length === 1)
  if (once.length) return { why: 'only time', record: best(once)! }
  if (finished.length) return { why: 'best', record: best(finished)! }
  const tried = best(records.filter((r) => r.outcome.wayUsed))
  return tried && { why: 'unfinished', record: tried }
}

const ADJECTIVES: Record<Moment['why'] | 'nothing', readonly string[]> = {
  turned: ['Turning', 'Changed', 'Wayward', 'Restless', 'Second'],
  'only time': ['Lone', 'Only', 'Unlikely', 'Stray', 'Sudden'],
  best: ['Steady', 'Faithful', 'Bright', 'Patient', 'Certain'],
  unfinished: ['Cracked', 'Unfinished', 'Bent', 'Hollow', 'Chipped'],
  nothing: ['Silent', 'Distant', 'Untouched', 'Passing', 'Quiet'],
}

function lineFor(moment: Moment | null, session: Session): string {
  if (!moment) return 'You walked three laps and stopped for nothing.'
  const { why, record } = moment
  const title = SCENES[record.encounterId].title.replace(/^The/, 'the')
  const way = record.outcome.wayUsed!
  const deed = DEEDS[record.encounterId][way]!
  const time = LAP_NAMES[spotFor(record.index).lap].toLowerCase()
  switch (why) {
    case 'turned':
      return way === CHARACTER_TRAIT[session.character]
        ? `You ${deed}, and the road called you a ${STYLE_NAME[way]} again.`
        : `You ${deed}, and the road began to call you a ${STYLE_NAME[way]}.`
    case 'only time': return `You ${deed}. It was the only time you ${DID[way]}.`
    case 'best': return `One ${time}, you ${deed}.`
    case 'unfinished': return `You stopped for ${title}, but left before it was done.`
  }
}

function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

/**
 * Makes the relic for a finished session, from what happened in it and a one-time random value.
 * It never looks the same as one of the `others`.
 */
export function createRelic(session: Session, nonce: number, others: readonly Relic[] = []): Relic {
  const history = session.records.map((r) => [r.encounterId, r.outcome.wayUsed, r.outcome.finished, r.outcome.activeSeconds])
  const moment = notableMoment(session)
  const taken = new Set(others.map((r) => r.art.join()))
  for (let attempt = 0; ; attempt++) {
    const seed = hash(JSON.stringify([history, nonce, attempt]))
    const relic = make(seed, moment, session)
    if (!taken.has(relic.art.join())) return relic
  }
}

function make(seed: number, moment: Moment | null, session: Session): Relic {
  const rng = createRng(seed)
  const pick = <T>(list: readonly T[]) => list[randomInt(rng, list.length)]
  const record = moment?.record ?? session.records.at(-1)!
  const { main, second } = encounterById(record.encounterId)
  const way = record.outcome.wayUsed ?? 'explore'
  const spot = spotFor(record.index)
  const [m, l, d] = METALS[spot.lap]
  const g = GEMS[way === main ? second : main]
  const form = pick(FORMS[way])
  const art = draw(form.draw, rng)
  return {
    seed,
    name: `The ${pick(ADJECTIVES[moment?.why ?? 'nothing'])} ${form.name} of ${PLACES[spot.stop].name}`,
    line: lineFor(moment, session),
    colors: { o: '#1d1a26', m, l, d, g, e: uniform(rng) < 0.5 ? d : g },
    art,
  }
}

/** Silver in the morning, gold in the afternoon, copper in the evening. */
const METALS = [
  ['#aeb6c8', '#eef1f8', '#6f7891'],
  ['#e0a83c', '#ffe7a3', '#9a6820'],
  ['#c8795a', '#f7c8a6', '#7e4232'],
] as const
const GEMS: Record<Trait, string> = { fight: '#e4574a', restore: '#5fbf6a', explore: '#4fa3e0', deal: '#b57ae0' }

/** Everything is drawn in mirrored pairs around the middle, apart from a few deliberate details. */
interface Pen {
  rng: Rng
  /** A block, and its mirror image. */
  both(ink: Ink, x: number, y: number, w: number, h: number): void
  one(ink: Ink, x: number, y: number, w: number, h: number): void
  /** Rows centred on the middle, given half of each width. */
  shape(ink: Ink, y: number, halfWidths: readonly number[]): void
  /** A random mirrored pattern, only over metal. */
  engrave(x: number, y: number, h: number): void
  between(low: number, high: number): number
}

function draw(form: (p: Pen) => void, rng: Rng): string[] {
  const size = RELIC_SIZE
  const cells: (Ink | '.')[][] = Array.from({ length: size }, () => Array<Ink | '.'>(size).fill('.'))
  const pen: Pen = {
    rng,
    one(ink, x, y, w, h) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (cells[j]?.[i]) cells[j][i] = ink
    },
    both(ink, x, y, w, h) {
      pen.one(ink, x, y, w, h)
      pen.one(ink, size - x - w, y, w, h)
    },
    shape(ink, y, halfWidths) {
      halfWidths.forEach((half, i) => pen.one(ink, size / 2 - half, y + i, 2 * half, 1))
    },
    engrave(x, y, h) {
      for (let j = y; j < y + h; j++) {
        for (let i = x; i < size / 2; i++) if (cells[j][i] === 'm' && uniform(rng) < 0.45) pen.both('e', i, j, 1, 1)
      }
    },
    between: (low, high) => low + randomInt(rng, high - low + 1),
  }
  form(pen)
  const filled = (y: number, x: number) => (cells[y]?.[x] ?? '.') !== '.'
  return cells.map((row, y) => row.map((c, x) =>
    c === '.' && (filled(y - 1, x) || filled(y + 1, x) || filled(y, x - 1) || filled(y, x + 1)) ? 'o' : c).join(''))
}

const disc = (radius: number) =>
  Array.from({ length: 2 * radius }, (_, i) => Math.round(Math.sqrt(radius ** 2 - (i + 0.5 - radius) ** 2)))

const FORMS: Record<Trait, readonly { name: string; draw: (p: Pen) => void }[]> = {
  fight: [
    { name: 'Blade', draw: (p) => {
      const half = p.between(2, 3)
      const length = p.between(9, 11)
      p.shape('m', 1, [1, ...Array<number>(length).fill(half)])
      p.engrave(11 - half, 3, length - 1)
      p.one('l', 10 - half, 2, 1, length)
      const guard = p.between(4, 6)
      p.shape('d', length + 2, [guard, p.between(1, guard)])
      const grip = p.between(2, 3)
      p.shape('d', length + 4, Array<number>(grip).fill(1))
      p.shape('g', length + 4 + grip, [p.between(1, 2), 1])
    } },
    { name: 'Shield', draw: (p) => {
      const w = p.between(6, 7)
      const rows = [w - 1, w, w, w, w, w, w, w - 1, w - 1, w - 2, w - 3, w - 4, 1]
      p.shape('d', 3, rows)
      p.shape('m', 4, rows.slice(0, -2).map((v) => Math.max(1, v - 1)))
      p.engrave(10 - w + 2, 5, 8)
      p.one('l', 10 - w + 1, 5, 1, 5)
      p.shape('g', p.between(6, 9), p.rng.state % 2 ? [1, 1] : [1, 2, 1])
    } },
    { name: 'Helm', draw: (p) => {
      p.shape('g', p.between(1, 2), [1, 1, 1, 1])
      p.shape('m', 4, [3, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 5])
      p.engrave(5, 5, 4)
      p.one('l', 5, 6, 1, 6)
      p.both('o', 5, 10, p.between(3, 4), p.between(1, 2))
      p.one('o', 9, 11, 2, 5)
      p.shape('d', 9, [6])
    } },
  ],
  restore: [
    { name: 'Chalice', draw: (p) => {
      const w = p.between(5, 6)
      p.shape('g', 2, [w - 1])
      p.shape('m', 3, [w, w, w, w, w - 1, w - 2])
      p.engrave(10 - w + 1, 4, 4)
      p.one('l', 10 - w, 3, 1, 4)
      const stem = p.between(3, 5)
      p.shape('d', 9, Array<number>(stem).fill(1))
      p.shape('g', 9 + (stem >> 1), [p.between(1, 2)])
      p.shape('m', 9 + stem, [3, p.between(4, 5)])
    } },
    { name: 'Lantern', draw: (p) => {
      const w = p.between(4, 5)
      p.shape('d', 1, [2]); p.both('d', 7, 2, 1, 2)
      p.shape('m', 4, [2, w, w + 1])
      p.shape('g', 7, Array<number>(8).fill(w))
      p.shape('l', p.between(8, 9), [1, 2, 2, 1])
      p.both('d', 10 - w, 7, 1, 8)
      for (let y = 7; y < 15; y++) if (uniform(p.rng) < 0.6) p.both('d', 10 - w + 1, y, p.between(1, w - 2), 1)
      p.engrave(9 - w, 4, 3)
      p.shape('m', 15, [w + 1, w])
      p.engrave(9 - w, 15, 2)
    } },
    { name: 'Leaf', draw: (p) => {
      const w = p.between(5, 6)
      p.shape('m', 1, [1, 2, 3, 4, w, w, w, w, 4, 4, 3, 2, 1])
      p.engrave(4, 3, 10)
      p.one('d', 9, 3, 2, 15)
      p.one('l', 10 - w, 5, 1, 3)
      p.both('g', p.between(6, 8), p.between(5, 9), 1, 2)
    } },
  ],
  explore: [
    { name: 'Key', draw: (p) => {
      const r = 4
      p.shape('m', 1, disc(r))
      p.engrave(10 - r, 1, 2 * r)
      p.shape(uniform(p.rng) < 0.5 ? 'g' : 'o', r, [1, 1])
      p.one('m', 9, 1 + 2 * r, 2, 18 - 2 * r)
      p.one('l', 9, 1 + 2 * r, 1, 18 - 2 * r)
      for (let y = 12; y < 19; y += 2) p.one('m', 11, y, p.between(0, 4), 1)
      p.shape('d', 2 + 2 * r, [2])
    } },
    { name: 'Compass', draw: (p) => {
      p.shape('d', 1, [1, 2])
      p.shape('m', 3, disc(8))
      p.engrave(2, 4, 14)
      p.shape('o', 6, disc(5))
      const angle = uniform(p.rng) * Math.PI * 2
      for (let i = -4; i <= 4; i++) {
        p.one(i > 0 ? 'g' : 'l', Math.round(9.5 + i * Math.cos(angle)), Math.round(10.5 + i * Math.sin(angle)), 1, 1)
      }
    } },
    { name: 'Mirror', draw: (p) => {
      const r = p.between(5, 6)
      p.shape('m', 1, disc(r))
      p.engrave(10 - r, 1, 2 * r)
      p.shape('g', 3, disc(r - 2))
      const x = p.between(7, 9)
      for (let i = 0; i < 3; i++) p.one('l', x + i, r + 2 - i, 1, 1)
      p.shape('m', 1 + 2 * r, Array.from({ length: 17 - 2 * r }, () => p.between(1, 2)))
      p.engrave(8, 1 + 2 * r, 17 - 2 * r)
      p.shape('d', 18, [p.between(1, 3)])
    } },
  ],
  deal: [
    { name: 'Coin', draw: (p) => {
      const r = p.between(7, 8)
      p.shape('d', 10 - r, disc(r))
      p.shape('m', 11 - r, disc(r - 1))
      p.engrave(12 - r, 12 - r, 2 * r - 4)
      p.one('l', 12 - r, 8, 1, 4)
      const hole = p.between(0, 2)
      if (hole) p.shape(hole === 1 ? 'o' : 'g', 9, [1, 1])
    } },
    { name: 'Mask', draw: (p) => {
      const w = p.between(6, 7)
      p.shape('m', 3, [w - 1, w, w, w, w, w, w, w - 1, w - 1, w - 2, w - 3, 2])
      p.engrave(10 - w + 1, 4, 3)
      p.engrave(10 - w + 1, 10, 4)
      p.both('o', 5, 7, p.between(2, 3), p.between(1, 2))
      p.shape('g', p.between(3, 4), [1, 1])
      p.one('l', 10 - w, 5, 1, 4)
      p.shape('o', 12, [p.between(1, 2)])
    } },
    { name: 'Ring', draw: (p) => {
      p.shape('m', 6, disc(6))
      p.engrave(4, 7, 11)
      p.shape('o', 8, disc(4))
      p.one('l', 4, 10, 1, 4)
      const w = p.between(2, 3)
      p.shape('d', 5, [w + 1])
      p.shape('g', 2, [w - 1, w, w])
      p.one('l', 10 - w + 1, 3, 1, 1)
    } },
  ],
}

const text = (v: unknown, longest: number) => typeof v === 'string' && v.length > 0 && v.length <= longest
const ROW = new RegExp(`^[.${INKS.join('')}]{${RELIC_SIZE}}$`)

export function isRelic(v: unknown): v is Relic {
  const r = v as Record<string, unknown> | null | undefined
  const colors = r?.colors as Record<string, unknown> | null | undefined
  return !!r && !!colors && Number.isFinite(r.seed) && text(r.name, 80) && text(r.line, 200)
    && INKS.every((ink) => typeof colors[ink] === 'string' && /^#[0-9a-f]{6}$/i.test(colors[ink]))
    && Array.isArray(r.art) && r.art.length === RELIC_SIZE && r.art.every((row) => typeof row === 'string' && ROW.test(row))
}
