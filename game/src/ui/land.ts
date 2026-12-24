import { HEIGHT, WIDTH } from '../play/clearing.ts'
import { roadY, type Place, type Scenery } from '../play/road.ts'
import { createRng, randomInt, uniform } from '../rl/rng.ts'
import type { Trait } from '../rl/traits.ts'
import { darkStone, darkWood, stone, wood, type Rect } from './sprites.ts'

interface Mood { grass: string; tuft: string; road: string; leaf: string; leafDark: string; bits: string[] }

/** The land leans toward the style the RL believes in. */
const MOODS: Record<Trait, Mood> = {
  fight: { grass: '#8f9a52', tuft: '#7b8545', road: '#c0a071', leaf: '#c0703a', leafDark: '#96532b', bits: ['#9a9aa6', '#a5483c'] },
  restore: { grass: '#78b066', tuft: '#659a55', road: '#d3b98a', leaf: '#4f9150', leafDark: '#3b7340', bits: ['#f4ecd8', '#f0a5b8', '#f6d767'] },
  explore: { grass: '#5f9c8a', tuft: '#4f8776', road: '#b0a68f', leaf: '#3f7380', leafDark: '#2f5865', bits: ['#c98fd6', '#cfe6ee'] },
  deal: { grass: '#b0a852', tuft: '#9a9244', road: '#dcc28c', leaf: '#8b9a3e', leafDark: '#6d7a30', bits: ['#f2b64c', '#d9534a'] },
}

const water = (r: Rect, x: number, y: number, w: number, h: number) => {
  r('#4d86b5', x + 4, y, w - 8, h); r('#4d86b5', x, y + 4, w, h - 8)
  r('#6fa5cf', x + 8, y + 6, 14, 2); r('#6fa5cf', x + w - 26, y + h - 9, 12, 2)
}
const tree = (r: Rect, m: Mood, x: number, y: number) => {
  r('#0003', x - 9, y + 13, 20, 4); r(darkWood, x - 2, y + 6, 5, 9)
  r(m.leafDark, x - 11, y - 8, 23, 16); r(m.leaf, x - 9, y - 13, 19, 16); r(m.leaf, x - 11, y - 6, 8, 8)
}
const standing = (r: Rect, x: number, y: number, w: number, h: number) => {
  r('#0003', x - 2, y + h - 2, w + 6, 4); r(stone, x, y, w, h); r(darkStone, x, y, 3, h); r('#6f9a5e', x + 3, y + h - 4, w - 3, 4)
}

/** What makes each place easy to recognise. Kept to the sides, away from the encounter. */
const SCENERY: Record<Scenery, (r: Rect, m: Mood) => void> = {
  ford: (r) => {
    r('#4d86b5', 72, 0, 34, HEIGHT)
    for (let y = 12; y < HEIGHT; y += 31) { r('#6fa5cf', 78, y, 10, 2); r('#6fa5cf', 90, y + 14, 9, 2) }
  },
  stones: (r) => { standing(r, 60, 62, 13, 34); standing(r, 84, 50, 11, 28); standing(r, 112, 68, 12, 24); standing(r, 392, 58, 14, 36); standing(r, 420, 76, 11, 22) },
  pond: (r) => { water(r, 352, 48, 96, 54); r('#5f9a55', 372, 62, 8, 4); r('#5f9a55', 414, 82, 9, 4); r('#f0a5b8', 375, 60, 3, 3) },
  orchard: (r, m) => {
    for (const [x, y] of [[62, 66], [104, 62], [62, 112], [104, 116], [382, 66], [424, 62], [382, 116], [424, 112]]) {
      tree(r, m, x, y); r('#e4574a', x - 5, y - 7, 3, 3); r('#e4574a', x + 4, y - 3, 3, 3); r('#e4574a', x - 1, y + 1, 3, 3)
    }
  },
  ruins: (r) => {
    r(darkStone, 48, 58, 66, 8); r(stone, 48, 52, 66, 7); r(darkStone, 48, 58, 9, 44); r(stone, 48, 54, 6, 46)
    r(stone, 84, 88, 13, 6); r(stone, 104, 102, 9, 5)
    standing(r, 380, 52, 12, 46); standing(r, 414, 72, 12, 26); r(stone, 376, 48, 20, 6)
  },
  meadow: (r) => {
    for (let i = 0; i < 54; i++) {
      const x = i % 2 ? 44 + ((i * 37) % 92) : 350 + ((i * 37) % 100)
      const y = 50 + ((i * 23) % 84)
      r('#f6d767', x, y, 3, 3); r('#4f9150', x + 1, y + 3, 1, 3)
    }
  },
  hollow: (r, m) => {
    for (const [x, y] of [[46, 58], [74, 74], [50, 98], [104, 56], [376, 60], [404, 82], [434, 60], [430, 106]]) {
      for (let k = 0; k < 4; k++) { r(m.leafDark, x - 12 + k * 3, y + 9 - k * 3, 3, 4); r(m.leafDark, x + 9 - k * 3, y + 9 - k * 3, 3, 4) }
      r(m.leaf, x - 1, y - 6, 3, 19)
    }
  },
  fence: (r) => {
    for (const [from, to] of [[34, 150], [346, 452]]) {
      r(wood, from, 72, to - from - 26, 3); r(wood, from, 82, to - from - 12, 3)
      for (let x = from; x < to; x += 19) { r('#0003', x - 1, 93, 8, 3); r(darkWood, x, 66, 5, 28) }
    }
  },
}

/** Draws a place. The same seed gives the same grass, flowers and trees on every lap. */
export function drawLand(r: Rect, place: Place, trait: Trait, seed: number): void {
  const m = MOODS[trait]
  const rng = createRng(seed)
  r(m.grass, 0, 0, WIDTH, HEIGHT)
  for (let i = 0; i < 260; i++) r(m.tuft, randomInt(rng, WIDTH), randomInt(rng, HEIGHT), 2 + randomInt(rng, 3), 1)
  for (let i = 0; i < 46; i++) {
    const x = randomInt(rng, WIDTH)
    const y = uniform(rng) < 0.6 ? 45 + randomInt(rng, 115) : 205 + randomInt(rng, 55)
    const c = m.bits[randomInt(rng, m.bits.length)]
    r(c, x, y, 2, 2); r(m.tuft, x, y + 2, 1, 2)
  }
  SCENERY[place.scenery](r, m)
  for (let x = 0; x < WIDTH; x += 4) {
    const y = roadY(place, x + 2)
    r(m.tuft, x, y - 11, 4, 30); r(m.road, x, y - 9, 4, 26)
  }
  for (let i = 0; i < 40; i++) {
    const x = randomInt(rng, WIDTH)
    r('#0000001a', x, roadY(place, x) - 7 + randomInt(rng, 22), 3, 1)
  }
  for (let x = -4; x < WIDTH + 10; x += 21) tree(r, m, x + randomInt(rng, 9), 8 + randomInt(rng, 9))
  for (let x = 6; x < WIDTH + 10; x += 21) tree(r, m, x + randomInt(rng, 9), HEIGHT + 2 + randomInt(rng, 5))
}
