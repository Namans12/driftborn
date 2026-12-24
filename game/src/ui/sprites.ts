import type { Prop, Scene } from '../play/content.ts'
import { HEIGHT, ROAD_Y, WIDTH } from '../play/clearing.ts'
import { createRng, randomInt, uniform } from '../rl/rng.ts'
import type { Character, Trait } from '../rl/traits.ts'

/** All art is drawn here in code, one rectangle at a time. */
type Draw = (r: Rect, mended?: boolean) => void
type Rect = (color: string, x: number, y: number, w: number, h: number) => void

export interface Sprite {
  width: number
  height: number
  draw: Draw
}

const person = (hair: string, top: string, legs: string, extra: Draw = () => {}): Sprite => ({
  width: 16,
  height: 20,
  draw: (r) => {
    r('#0003', 3, 18, 10, 2)
    r(legs, 5, 14, 2, 5); r(legs, 9, 14, 2, 5)
    r(top, 4, 8, 8, 7); r(top, 3, 9, 1, 4); r(top, 12, 9, 1, 4)
    r('#e8b98f', 3, 13, 1, 1); r('#e8b98f', 12, 13, 1, 1)
    r('#e8b98f', 5, 3, 6, 5)
    r(hair, 4, 1, 8, 3); r(hair, 4, 3, 1, 3); r(hair, 11, 3, 1, 3)
    r('#2a2233', 6, 5, 1, 1); r('#2a2233', 9, 5, 1, 1)
    extra(r)
  },
})

export const PLAYERS: Record<Character, Sprite> = {
  knight: person('#8d95a8', '#5d7fb8', '#454b5e', (r) => {
    r('#c9cfdd', 4, 0, 8, 3); r('#c9cfdd', 4, 3, 1, 4); r('#c9cfdd', 11, 3, 1, 4); r('#d9534a', 7, -0, 2, 1)
    r('#e6e9f2', 13, 5, 1, 8); r('#8a6a3c', 12, 12, 3, 1)
  }),
  healer: person('#7a4a2e', '#e9e4d4', '#8f7f9d', (r) => {
    r('#6fae6a', 4, 0, 8, 2); r('#6fae6a', 3, 2, 2, 5); r('#6fae6a', 11, 2, 2, 5)
    r('#d9534a', 7, 9, 2, 4); r('#d9534a', 6, 10, 4, 2)
  }),
}

export const FOES: Record<Scene['foe'], Sprite> = {
  raider: person('#2f2a33', '#8a3d36', '#3b3540', (r) => {
    r('#2f2a33', 5, 6, 6, 2); r('#c9cfdd', 13, 7, 1, 6)
  }),
  wolf: {
    width: 20, height: 14,
    draw: (r) => {
      r('#0003', 2, 12, 16, 2)
      r('#6b6f7d', 3, 4, 12, 5); r('#6b6f7d', 13, 1, 5, 6); r('#6b6f7d', 0, 3, 4, 2)
      r('#565a67', 13, 0, 2, 2); r('#565a67', 16, 0, 2, 2); r('#565a67', 4, 9, 2, 4); r('#565a67', 12, 9, 2, 4)
      r('#ffd34d', 16, 3, 1, 1); r('#2a2233', 18, 4, 1, 1)
    },
  },
  ghost: {
    width: 16, height: 20,
    draw: (r) => {
      r('#cfe6ee', 4, 1, 8, 15); r('#cfe6ee', 3, 4, 10, 11); r('#cfe6ee', 3, 15, 2, 3); r('#cfe6ee', 7, 15, 2, 3); r('#cfe6ee', 11, 15, 2, 3)
      r('#33415c', 5, 6, 2, 3); r('#33415c', 9, 6, 2, 3); r('#33415c', 7, 11, 2, 2)
    },
  },
}

const shadow = (r: Rect, x: number, y: number, w: number) => r('#0003', x, y, w, 3)
const place = (sprite: Sprite, dx: number, dy: number): Draw => (r) =>
  sprite.draw((c, x, y, w, h) => r(c, x + dx, y + dy, w, h))
const prop = (draw: Draw): Sprite => ({ width: 56, height: 56, draw })

const wood = '#8a6a3c'
const darkWood = '#654a2a'
const stone = '#9a9aa6'
const darkStone = '#74747f'

export const PROPS: Record<Prop, Sprite> = {
  tower: prop((r, mended) => {
    shadow(r, 12, 52, 32)
    r(stone, 16, 14, 24, 40); r(darkStone, 16, 14, 5, 40); r(stone, 13, 8, 30, 8)
    for (const x of [13, 22, 31, 39]) r(stone, x, 4, 4, 5)
    r('#2a2233', 25, 42, 7, 12); r('#2a2233', 26, 22, 4, 7)
    if (mended) return
    r('#e4574a', 17, 1, 5, 9); r('#f2b64c', 18, 3, 3, 7); r('#e4574a', 33, 0, 7, 11); r('#f2b64c', 35, 3, 3, 8)
    r('#e4574a', 25, 18, 6, 6); r('#f2b64c', 27, 20, 2, 5)
  }),
  camp: prop((r) => {
    shadow(r, 4, 51, 48)
    for (let i = 0; i < 12; i++) r(i % 4 < 2 ? '#b0563f' : '#c97f5a', 17 - i, 16 + i * 3, 10 + i * 2, 3)
    r('#2a2233', 19, 40, 7, 12)
    r(wood, 38, 38, 14, 14); r(darkWood, 38, 44, 14, 2); r(darkWood, 44, 38, 2, 14)
    r('#f2b64c', 41, 35, 3, 3); r('#8fb7e8', 46, 34, 3, 4)
  }),
  bridge: prop((r) => {
    r('#4d86b5', 0, 24, 56, 24); r('#6fa5cf', 6, 30, 12, 2); r('#6fa5cf', 36, 41, 13, 2)
    r(wood, 18, 14, 22, 42)
    for (let y = 16; y < 56; y += 5) r(darkWood, 18, y, 22, 1)
    r(darkWood, 15, 12, 4, 44); r(darkWood, 39, 12, 4, 44)
    r('#d9534a', 19, 20, 20, 3); r('#f4ecd8', 24, 20, 5, 3); r('#f4ecd8', 34, 20, 4, 3)
  }),
  wolf: prop((r, mended) => {
    shadow(r, 8, 47, 42)
    r('#7d8190', 12, 33, 28, 13); r('#7d8190', 36, 27, 12, 13); r('#7d8190', 6, 39, 8, 5)
    r('#656977', 37, 24, 4, 5); r('#656977', 44, 24, 4, 5); r('#656977', 14, 44, 10, 4); r('#656977', 30, 44, 10, 4)
    r('#ffd34d', 44, 31, 2, 2); r('#2a2233', 47, 34, 2, 2)
    if (mended) r('#f4ecd8', 19, 33, 6, 13)
    else { r('#d9534a', 20, 35, 6, 4); r('#d9534a', 23, 38, 3, 4) }
  }),
  well: prop((r, mended) => {
    shadow(r, 10, 51, 36)
    r(stone, 12, 34, 32, 18); r(darkStone, 12, 42, 32, 2); r(darkStone, 20, 34, 2, 8); r(darkStone, 34, 44, 2, 8)
    const [water, glint] = mended ? ['#4d9fd0', '#cfe6ee'] : ['#23192e', '#7c4d9e']
    r(water, 15, 32, 26, 6); r(glint, 19, 33, 5, 2); r(glint, 30, 35, 6, 2)
    r(darkWood, 13, 14, 3, 20); r(darkWood, 40, 14, 3, 20)
    r('#a5483c', 9, 9, 38, 4); r('#bd5c4b', 13, 5, 30, 4)
    r('#d8c9a3', 27, 13, 1, 12); r(wood, 24, 24, 7, 6)
  }),
  mule: prop((r, mended) => {
    shadow(r, 6, 49, 44)
    r('#8d7258', 10, 32, 30, 15); r('#8d7258', 38, 24, 11, 10); r('#6d5742', 40, 16, 3, 9); r('#6d5742', 45, 16, 3, 9)
    r('#bfa88c', 46, 30, 5, 4); r('#2a2233', 44, 27, 2, 1)
    r('#6d5742', 12, 46, 9, 4); r('#6d5742', 29, 46, 9, 4); r('#6d5742', 7, 34, 3, 9)
    if (mended) return
    r(wood, 14, 18, 13, 14); r(darkWood, 14, 24, 13, 2); r('#c97f5a', 27, 22, 9, 10)
  }),
  crypt: prop((r) => {
    shadow(r, 6, 52, 44)
    r(darkStone, 8, 20, 40, 34); r(stone, 6, 16, 44, 6); r(stone, 14, 11, 28, 5); r(stone, 22, 7, 12, 4)
    r('#171320', 20, 28, 16, 26); r('#33415c', 23, 34, 3, 2); r('#33415c', 30, 34, 3, 2)
    r(stone, 37, 28, 5, 26); r('#6f9a5e', 8, 46, 6, 8); r('#6f9a5e', 44, 40, 4, 14)
  }),
  statue: prop((r, mended) => {
    shadow(r, 8, 52, 42)
    r(darkStone, 16, 42, 26, 12); r(stone, 18, 38, 22, 5)
    r(stone, 22, 20, 14, 18); r(stone, 18, 22, 4, 9); r(darkStone, 22, 20, 3, 18); r('#6f9a5e', 30, 32, 7, 6); r('#6f9a5e', 16, 48, 9, 6)
    const [x, y] = mended ? [26, 12] : [44, 46]
    r(stone, x, y, 8, 8); r('#2a2233', x + 2, y + 3, 1, 1); r('#2a2233', x + 5, y + 3, 1, 1)
  }),
  hermit: prop((r) => {
    shadow(r, 24, 50, 28)
    r('#5d5148', 28, 24, 26, 28); r('#746659', 32, 18, 18, 8); r('#171320', 34, 34, 13, 18)
    place(person('#d9d5cb', '#6d6a4f', '#4c4a3a', (q) => { q('#d9d5cb', 5, 7, 6, 5); q(darkWood, 14, 3, 1, 16) }), 10, 33)(r)
  }),
  smuggler: prop((r) => {
    place(person('#2b2733', '#3f4a5c', '#2f2c38', (q) => { q('#2b2733', 3, 0, 10, 3); q('#c9cfdd', 13, 11, 3, 1) }), 12, 33)(r)
    shadow(r, 31, 51, 20)
    r(wood, 32, 38, 18, 14); r(darkWood, 32, 44, 18, 2); r('#8fb7e8', 35, 33, 4, 6); r('#d9534a', 41, 34, 4, 5)
  }),
  farmer: prop((r, mended) => {
    const [crop, cropDark] = mended ? ['#5fae4e', '#e8c14a'] : ['#a6934a', '#8a7838']
    for (let row = 0; row < 3; row++) {
      r('#6f5236', 4, 18 + row * 9, 48, 4)
      for (let x = 6; x < 50; x += 7) { r(crop, x, 12 + row * 9, 2, 7); r(cropDark, x + 2, 14 + row * 9, 2, 2) }
    }
    place(person('#a3672f', '#4f7d9c', '#5b4a35', (q) => { q('#d8b765', 2, 1, 12, 2); q('#d8b765', 5, -1, 6, 2) }), 20, 36)(r)
  }),
  cart: prop((r) => {
    shadow(r, 16, 51, 36)
    r('#7c4d9e', 22, 12, 30, 5)
    for (let x = 22; x < 52; x += 10) r('#f4ecd8', x, 12, 5, 5)
    r(darkWood, 23, 17, 2, 18); r(darkWood, 49, 17, 2, 18)
    r(wood, 20, 33, 34, 11); r(darkWood, 20, 38, 34, 1)
    r('#f2b64c', 25, 28, 5, 5); r('#6fae6a', 32, 27, 4, 6); r('#d9534a', 39, 29, 6, 4)
    r(darkWood, 24, 43, 9, 9); r(stone, 27, 46, 3, 3); r(darkWood, 42, 43, 9, 9); r(stone, 45, 46, 3, 3)
    place(person('#7a4a2e', '#b0563f', '#454b5e', (q) => q('#7c4d9e', 4, 0, 8, 2)), 2, 34)(r)
  }),
}

export const FOUND: Sprite = {
  width: 10, height: 10,
  draw: (r) => { r('#0003', 1, 8, 8, 2); r('#f2b64c', 2, 2, 6, 6); r('#fff1c2', 3, 3, 2, 2); r('#c98a2b', 2, 7, 6, 1) },
}

interface Mood { grass: string; tuft: string; road: string; leaf: string; leafDark: string; bits: string[] }

/** The land leans toward the style the RL believes in. */
const MOODS: Record<Trait, Mood> = {
  fight: { grass: '#8f9a52', tuft: '#7b8545', road: '#c0a071', leaf: '#c0703a', leafDark: '#96532b', bits: ['#9a9aa6', '#a5483c'] },
  restore: { grass: '#78b066', tuft: '#659a55', road: '#d3b98a', leaf: '#4f9150', leafDark: '#3b7340', bits: ['#f4ecd8', '#f0a5b8', '#f6d767'] },
  explore: { grass: '#5f9c8a', tuft: '#4f8776', road: '#b0a68f', leaf: '#3f7380', leafDark: '#2f5865', bits: ['#c98fd6', '#cfe6ee'] },
  deal: { grass: '#b0a852', tuft: '#9a9244', road: '#dcc28c', leaf: '#8b9a3e', leafDark: '#6d7a30', bits: ['#f2b64c', '#d9534a'] },
}

export function drawGround(r: Rect, trait: Trait, seed: number): void {
  const m = MOODS[trait]
  const rng = createRng(seed)
  r(m.grass, 0, 0, WIDTH, HEIGHT)
  for (let i = 0; i < 260; i++) r(m.tuft, randomInt(rng, WIDTH), randomInt(rng, HEIGHT), 2 + randomInt(rng, 3), 1)
  r(m.tuft, 0, ROAD_Y - 11, WIDTH, 2)
  r(m.road, 0, ROAD_Y - 9, WIDTH, 26)
  r(m.tuft, 0, ROAD_Y + 17, WIDTH, 2)
  for (let i = 0; i < 40; i++) r('#0000001a', randomInt(rng, WIDTH), ROAD_Y - 7 + randomInt(rng, 22), 3, 1)
  for (let i = 0; i < 46; i++) {
    const x = randomInt(rng, WIDTH)
    const y = uniform(rng) < 0.6 ? 45 + randomInt(rng, 115) : 205 + randomInt(rng, 55)
    const c = m.bits[randomInt(rng, m.bits.length)]
    r(c, x, y, 2, 2); r(m.tuft, x, y + 2, 1, 2)
  }
  const tree = (x: number, y: number) => {
    r('#0003', x - 9, y + 13, 20, 4); r(darkWood, x - 2, y + 6, 5, 9)
    r(m.leafDark, x - 11, y - 8, 23, 16); r(m.leaf, x - 9, y - 13, 19, 16); r(m.leaf, x - 11, y - 6, 8, 8)
  }
  for (let x = -4; x < WIDTH + 10; x += 21) tree(x + randomInt(rng, 9), 8 + randomInt(rng, 9))
  for (let x = 6; x < WIDTH + 10; x += 21) tree(x + randomInt(rng, 9), HEIGHT + 2 + randomInt(rng, 5))
}

export function rectOn(ctx: CanvasRenderingContext2D): Rect {
  return (color, x, y, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
}
