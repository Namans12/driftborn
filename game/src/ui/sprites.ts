import type { Prop, Scene } from '../play/content.ts'
import type { Character } from '../rl/traits.ts'

/** All art is drawn here in code, one rectangle at a time. */
type Draw = (r: Rect, mended?: boolean) => void
export type Rect = (color: string, x: number, y: number, w: number, h: number) => void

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

export const FOES: Record<NonNullable<Scene['foe']>, Sprite> = {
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

export const wood = '#8a6a3c'
export const darkWood = '#654a2a'
export const stone = '#9a9aa6'
export const darkStone = '#74747f'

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
  shrine: prop((r, mended) => {
    shadow(r, 10, 52, 36)
    r(darkStone, 12, 44, 32, 9); r(stone, 15, 24, 5, 20); r(stone, 36, 24, 5, 20); r(stone, 10, 18, 36, 6); r(stone, 16, 13, 24, 5)
    r('#171320', 20, 24, 16, 20); r(wood, 25, 38, 6, 6)
    if (mended) { r('#f2b64c', 25, 30, 6, 8); r('#fff1c2', 27, 32, 2, 5) } else r('#565a67', 27, 35, 2, 3)
  }),
  ox: prop((r, mended) => {
    shadow(r, 4, 50, 48)
    const y = mended ? 0 : 8
    r('#6a4a38', 8, 22 + y, 34, 18); r('#6a4a38', 38, 18 + y, 13, 13); r('#d9c9a8', 36, 14 + y, 3, 5); r('#d9c9a8', 49, 14 + y, 3, 5)
    r('#c9a88c', 47, 26 + y, 5, 5); r('#2a2233', 44, 22 + y, 2, mended ? 2 : 1); r('#4f3628', 5, 24 + y, 3, 12)
    if (mended) for (const x of [10, 17, 31, 37]) r('#4f3628', x, 40, 4, 11)
    else { r('#4f3628', 10, 47, 12, 4); r('#4f3628', 28, 47, 12, 4) }
  }),
  wreck: prop((r) => {
    shadow(r, 2, 51, 52)
    r(darkWood, 6, 38, 44, 13); r(wood, 3, 33, 50, 6); r(wood, 1, 27, 8, 7); r('#171320', 20, 41, 9, 7); r('#171320', 36, 42, 5, 4)
    r(darkWood, 28, 4, 3, 30); r(darkWood, 18, 10, 22, 2)
    r('#d8c9a3', 19, 12, 9, 13); r('#d8c9a3', 31, 12, 8, 8); r('#d8c9a3', 33, 20, 3, 6)
  }),
  den: prop((r) => {
    shadow(r, 2, 51, 52)
    r('#6d5a45', 4, 24, 48, 28); r('#7f6a52', 9, 16, 38, 10); r('#7f6a52', 17, 11, 22, 6)
    r('#171320', 14, 28, 28, 24); r('#6f9a5e', 6, 20, 12, 4); r('#6f9a5e', 36, 13, 10, 4)
    r('#ffd34d', 22, 38, 3, 2); r('#ffd34d', 31, 38, 3, 2); r('#f4ecd8', 10, 49, 6, 2); r('#f4ecd8', 43, 48, 5, 2)
  }),
  collector: prop((r) => {
    r('#8a7a66', 26, 8, 28, 44); r('#a5483c', 23, 3, 33, 7); r(darkWood, 34, 24, 13, 28); r('#f2b64c', 44, 38, 2, 2)
    place(person('#2f2a33', '#4f4a3f', '#2f2c38', (q) => { q('#4f4a3f', 2, 7, 12, 9) }), 32, 33)(r)
    place(person('#d8b765', '#6d3f7a', '#3b3540', (q) => { q('#2f2a33', 4, -1, 8, 2); q('#f4ecd8', 12, 9, 4, 5) }), 10, 33)(r)
  }),
  ring: prop((r) => {
    r('#d8c9a3', 4, 26, 48, 26); r('#c9b88f', 4, 48, 48, 4)
    for (const x of [3, 50]) { r(darkWood, x, 16, 3, 36) }
    for (const y of [20, 27]) r('#d9534a', 5, y, 46, 1)
    place(person('#a3672f', '#e8b98f', '#a5483c', (q) => { q('#d9534a', 1, 9, 3, 3); q('#d9534a', 12, 9, 3, 3); q('#f2b64c', 4, 14, 8, 2) }), 20, 28)(r)
    r('#d9534a', 5, 44, 46, 1)
  }),
  tree: prop((r, mended) => {
    shadow(r, 14, 52, 30)
    r('#5b4636', 23, 22, 11, 31); r('#5b4636', 16, 48, 25, 5); r('#5b4636', 13, 20, 12, 4); r('#5b4636', 32, 17, 12, 4)
    const leaf = mended ? '#4f9150' : '#8d8f6a'
    r(leaf, 6, 6, 20, 14); r(leaf, 27, 3, 23, 14); r(leaf, 17, 0, 20, 10)
    for (const [x, y] of [[25, 26], [29, 34], [24, 41]]) {
      if (mended) r('#f4ecd8', x - 2, y, 8, 3)
      else { r('#8fd0e8', x, y, 4, 2); r('#8fd0e8', x + 1, y + 2, 1, 5) }
    }
  }),
  stag: prop((r, mended) => {
    shadow(r, 8, 51, 38)
    r('#a5744a', 12, 28, 24, 12); r('#a5744a', 33, 18, 6, 14); r('#a5744a', 35, 15, 10, 6); r('#f4ecd8', 10, 28, 3, 5)
    for (const x of [13, 18, 29, 33]) r('#7d5535', x, 40, 3, 12)
    r('#d9c9a8', 36, 5, 2, 10); r('#d9c9a8', 32, 6, 4, 2); r('#d9c9a8', 42, 5, 2, 10); r('#d9c9a8', 44, 6, 4, 2); r('#2a2233', 41, 17, 1, 1)
    if (!mended) { r('#9a9aa6', 10, 47, 10, 2); r('#9a9aa6', 5, 49, 6, 1); r(darkWood, 3, 44, 3, 8) }
  }),
  bell: prop((r, mended) => {
    shadow(r, 8, 52, 40)
    r(darkWood, 9, 8, 4, 45); r(darkWood, 43, 8, 4, 45); r(wood, 6, 5, 44, 5)
    r('#c98a2b', 21, 13, 14, 6); r('#c98a2b', 18, 19, 20, 14); r('#c98a2b', 15, 33, 26, 5); r('#ffe7a3', 21, 17, 2, 15); r('#7e5a1c', 26, 38, 4, 5)
    if (!mended) { r('#171320', 31, 20, 2, 7); r('#171320', 29, 27, 2, 6); r('#171320', 32, 32, 6, 6) }
  }),
  garden: prop((r, mended) => {
    r('#6f5236', 4, 20, 14, 30); r('#6f5236', 21, 20, 14, 30); r('#6f5236', 38, 20, 14, 30)
    for (const x of [4, 21, 38]) r(wood, x, 50, 14, 2)
    for (const [i, x] of [6, 12, 23, 29, 40, 46].entries()) {
      for (const y of [24, 34, 43]) {
        r(mended ? '#5fae4e' : '#8d8474', x, y, 2, 5)
        if (mended) r(['#f0a5b8', '#f6d767', '#c98fd6'][i % 3], x - 1, y - 3, 4, 3)
      }
    }
  }),
  courier: prop((r, mended) => {
    shadow(r, 10, 50, 30)
    if (mended) place(person('#7a4a2e', '#3f7380', '#454b5e', (q) => { q('#a5483c', 4, 0, 8, 2); q('#f4ecd8', 12, 9, 4, 3) }), 18, 32)(r)
    else {
      r('#3f7380', 14, 40, 22, 10); r('#e8b98f', 33, 37, 8, 7); r('#7a4a2e', 34, 34, 8, 4); r('#a5483c', 14, 42, 18, 4)
      r('#f4ecd8', 24, 37, 7, 5); r('#d9534a', 27, 39, 2, 2)
    }
    r('#a07a4a', 6, 42, 9, 9); r('#7d5c36', 6, 45, 9, 1)
  }),
  mill: prop((r, mended) => {
    shadow(r, 4, 52, 34)
    r('#b9a98c', 6, 20, 26, 33); r('#a5483c', 3, 12, 32, 9); r('#a5483c', 10, 7, 18, 5); r(darkWood, 15, 38, 9, 15); r('#2a2233', 12, 26, 5, 5)
    r('#4d86b5', 34, 46, 22, 8)
    r(darkWood, 42, 24, 3, 28); r(darkWood, 31, 36, 24, 3); r(wood, 34, 27, 18, 3); r(wood, 34, 45, 18, 3); r(wood, 34, 27, 3, 20); r(wood, 50, 27, 3, 20)
    if (mended) { r('#cfe6ee', 31, 48, 5, 2); r('#cfe6ee', 48, 50, 6, 2); r('#cfe6ee', 53, 30, 2, 12) } else r('#171320', 48, 33, 6, 8)
  }),
  cave: prop((r) => {
    shadow(r, 2, 52, 52)
    r(darkStone, 3, 18, 50, 35); r(stone, 8, 9, 38, 11); r(stone, 3, 18, 8, 22); r('#171320', 13, 24, 30, 29)
    r('#33415c', 17, 28, 4, 9); r('#33415c', 35, 27, 3, 12)
    for (const [x, y] of [[21, 40], [31, 36], [27, 46]]) { r('#8fd0e8', x, y, 2, 1); r('#8fd0e8', x + 4, y, 2, 1) }
  }),
  crater: prop((r) => {
    r('#5b4636', 4, 30, 48, 22); r('#3a2c25', 9, 33, 38, 15); r('#7d6248', 2, 28, 12, 6); r('#7d6248', 41, 29, 13, 6); r('#7d6248', 18, 50, 24, 4)
    r('#fff1c2', 23, 34, 9, 8); r('#8fd0e8', 21, 36, 13, 4); r('#ffffff', 26, 36, 3, 3)
    r('#8fd0e855', 25, 6, 5, 27); r('#565a6766', 14, 14, 3, 12); r('#565a6766', 38, 17, 3, 10)
  }),
  mosaic: prop((r, mended) => {
    r(stone, 4, 14, 48, 38); r(darkStone, 6, 16, 44, 34)
    const colors = mended ? ['#4fa3e0', '#3c7fc0', '#cfe6ee', '#f2b64c'] : ['#7d8c94', '#6d7a84', '#8f8a7a', '#94855f']
    for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) {
      if ((x === 3 || x === 4) && y > 1 && y < 5) continue
      r(colors[(x * 3 + y * 5 + ((x * y) % 3)) % 4], 8 + x * 5, 18 + y * 5, 4, 4)
    }
  }),
  nest: prop((r, mended) => {
    shadow(r, 6, 50, 44)
    r('#7d5c36', 6, 38, 44, 11); r('#a07a4a', 9, 34, 38, 6); r('#5b4326', 14, 36, 28, 4)
    for (const [x, y] of [[4, 43], [46, 41], [12, 47], [38, 48]]) r('#a07a4a', x, y, 8, 1)
    if (mended) { r('#cfe6ee', 18, 29, 7, 9); r('#cfe6ee', 27, 28, 7, 10); r('#8fb7e8', 20, 32, 2, 2); r('#8fb7e8', 30, 31, 2, 2) }
    else { r('#7d5c36', 2, 51, 9, 2); r('#a07a4a', 47, 50, 8, 2); r('#f4ecd8', 26, 30, 3, 6) }
  }),
  chest: prop((r) => {
    shadow(r, 24, 51, 30)
    r(wood, 24, 34, 28, 18); r('#a07a4a', 24, 29, 28, 7); r(darkStone, 24, 36, 28, 2); r(darkStone, 27, 29, 3, 23); r(darkStone, 46, 29, 3, 23); r('#f2b64c', 35, 34, 6, 8); r('#171320', 37, 37, 2, 3)
    place(person('#a5483c', '#7a6a3f', '#4c4a3a', (q) => { q('#f2b64c', 1, 11, 2, 5); q('#c9cfdd', 13, 11, 2, 5); q('#c98a2b', 12, 14, 2, 4) }), 5, 33)(r)
  }),
  mapmaker: prop((r) => {
    r(darkWood, 28, 22, 3, 30); r(darkWood, 48, 22, 3, 30); r('#f4ecd8', 25, 12, 28, 21)
    r('#4d86b5', 28, 20, 9, 2); r('#4d86b5', 36, 22, 2, 7); r('#6f9a5e', 41, 15, 8, 5); r('#d9534a', 44, 25, 2, 2); r('#e4574a', 31, 27, 1, 1)
    place(person('#d9d5cb', '#4f6d8a', '#454b5e', (q) => { q('#2a2233', 5, 5, 6, 1); q('#f4ecd8', 0, 10, 3, 5) }), 8, 33)(r)
    r('#f4ecd8', 3, 46, 5, 3); r('#f4ecd8', 21, 50, 5, 3)
  }),
  rider: prop((r) => {
    shadow(r, 6, 51, 44)
    r('#3d3540', 10, 32, 30, 11); r('#3d3540', 37, 20, 6, 16); r('#3d3540', 39, 18, 12, 6); r('#2a2430', 34, 19, 4, 14); r('#2a2430', 6, 32, 4, 13)
    for (const x of [12, 18, 31, 36]) r('#2a2430', x, 43, 3, 9)
    place(person('#2f2a33', '#a5483c', '#3b3540', (q) => { q('#171320', 5, 4, 6, 2); q('#f4ecd8', 6, 5, 1, 1); q('#f4ecd8', 9, 5, 1, 1); q('#d9534a', 1, 8, 3, 9) }), 17, 13)(r)
  }),
  gambler: prop((r) => {
    shadow(r, 20, 51, 32)
    place(person('#2f2a33', '#5b6b3f', '#3b3540'), 38, 20)(r)
    r(wood, 20, 38, 34, 4); r('#3f7a4c', 20, 35, 34, 4); r(darkWood, 23, 42, 3, 10); r(darkWood, 48, 42, 3, 10)
    r('#f4ecd8', 29, 32, 4, 4); r('#2a2233', 30, 33, 1, 1); r('#f4ecd8', 36, 33, 4, 4); r('#2a2233', 38, 34, 1, 1); r('#f2b64c', 44, 33, 5, 2)
    place(person('#7a4a2e', '#8f7f9d', '#454b5e'), 6, 33)(r)
  }),
  boat: prop((r, mended) => {
    r('#4d86b5', 0, 34, 56, 20); r('#6fa5cf', 5, 50, 12, 2); r('#6fa5cf', 38, 48, 13, 2)
    place(person('#d9d5cb', '#5d7fb8', '#454b5e', (q) => { q('#d8b765', 3, 1, 10, 2); q(darkWood, 14, -3, 1, 22) }), 19, 18)(r)
    r(wood, 8, 36, 40, 8); r(darkWood, 11, 44, 34, 4); r('#a07a4a', 5, 34, 46, 3)
    if (mended) r('#f4ecd8', 31, 38, 8, 6); else { r('#171320', 33, 39, 4, 4); r('#6fa5cf', 34, 43, 2, 7) }
  }),
  soldier: prop((r, mended) => {
    r(darkWood, 32, 38, 18, 3); r(darkWood, 34, 41, 2, 11); r(darkWood, 46, 41, 2, 11)
    const [blade, edge] = mended ? ['#c9cfdd', '#ffffff'] : ['#8a5a3c', '#a5744a']
    r(blade, 39, 8, 4, 26); r(edge, 39, 8, 1, 26); r('#f2b64c', 35, 33, 12, 3); r(darkWood, 40, 36, 2, 3)
    place(person('#d9d5cb', '#6b6f7d', '#454b5e', (q) => { q('#d9d5cb', 5, 7, 6, 2); q('#d9534a', 5, 10, 2, 2); q(darkWood, 1, 9, 1, 10) }), 11, 33)(r)
  }),
  tent: prop((r) => {
    shadow(r, 4, 52, 48)
    for (let i = 0; i < 12; i++) r(i % 4 < 2 ? '#5a3f7a' : '#7c5aa0', 25 - i * 2, 8 + i * 3, 6 + i * 4, 3)
    r('#2a1f3d', 21, 30, 14, 22); r('#f2b64c', 26, 3, 4, 5); r('#f6d767', 12, 34, 2, 2); r('#f6d767', 41, 30, 2, 2); r('#f6d767', 33, 18, 2, 2)
    place(person('#2f2a33', '#a5483c', '#5a3f7a', (q) => q('#f2b64c', 4, 1, 8, 1)), 20, 33)(r)
  }),
  goat: prop((r) => {
    shadow(r, 24, 51, 28)
    r(wood, 22, 30, 32, 3); r(wood, 22, 38, 32, 3); for (const x of [23, 36, 50]) r(darkWood, x, 26, 3, 26)
    r('#f4ecd8', 30, 40, 13, 8); r('#f4ecd8', 41, 35, 7, 7); r('#9a9aa6', 41, 32, 2, 3); r('#9a9aa6', 46, 32, 2, 3); r('#2a2233', 45, 37, 1, 1); r('#d8d0bc', 46, 42, 2, 3)
    r('#9a9aa6', 31, 48, 2, 4); r('#9a9aa6', 40, 48, 2, 4)
    place(person('#a3672f', '#7a6a3f', '#5b4a35', (q) => { q('#6f9a5e', 3, 0, 10, 2); q(darkWood, 14, 0, 1, 19); q(darkWood, 12, -1, 3, 2) }), 5, 33)(r)
  }),
}

export const FOUND: Sprite = {
  width: 10, height: 10,
  draw: (r) => { r('#0003', 1, 8, 8, 2); r('#f2b64c', 2, 2, 6, 6); r('#fff1c2', 3, 3, 2, 2); r('#c98a2b', 2, 7, 6, 1) },
}

export function rectOn(ctx: CanvasRenderingContext2D): Rect {
  return (color, x, y, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
}

export const MOUND: Sprite = {
  width: 16, height: 10,
  draw: (r) => { r('#0003', 0, 8, 16, 2); r('#6f5236', 1, 5, 14, 4); r('#86674a', 3, 2, 10, 4); r('#9a7a58', 5, 1, 5, 2) },
}
