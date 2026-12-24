import { expect, test } from 'vitest'
import { ROAD_Y, WIDTH, createClearing } from '../src/play/clearing.ts'
import { LAPS, LAP_NAMES, PLACES, roadY, spotFor } from '../src/play/road.ts'
import { MENU } from '../src/rl/menu.ts'
import { SESSION_LENGTH } from '../src/rl/session.ts'

const spots = Array.from({ length: SESSION_LENGTH }, (_, i) => spotFor(i))

test('a session is three full laps of the same eight places', () => {
  expect([PLACES.length, LAPS, LAP_NAMES.length]).toEqual([8, 3, 3])
  spots.forEach((s, i) => {
    expect(s.lap).toBe(Math.floor(i / 8))
    expect(s.place).toBe(spots[i % 8].place)
  })
})

test('light goes from morning to evening without jumps', () => {
  for (const { light } of spots) expect(light.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)).toBe(true)
  for (let i = 1; i < spots.length; i++) {
    spots[i].light.forEach((v, k) => expect(Math.abs(v - spots[i - 1].light[k])).toBeLessThan(30))
  }
  const brightness = (i: number) => spots[i].light.reduce((a, b) => a + b)
  expect(brightness(23)).toBeLessThan(brightness(8))
})

test('the road meets both edges at the same height everywhere, so places join up', () => {
  for (const place of PLACES) {
    expect([roadY(place, 0), roadY(place, WIDTH)]).toEqual([ROAD_Y, ROAD_Y])
  }
})

test('walking on keeps your height on the screen, within the walkable area', () => {
  expect(createClearing(MENU[0], 1).player.y).toBe(ROAD_Y)
  expect(createClearing(MENU[0], 1, { y: 120 }).player.y).toBe(120)
  expect(createClearing(MENU[0], 1, { y: 9999 }).player.y).toBeLessThan(270)
})
