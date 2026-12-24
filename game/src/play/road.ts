import { SESSION_LENGTH } from '../rl/session.ts'
import { ROAD_Y, WIDTH } from './clearing.ts'

/** The loop road: eight places, passed once on every lap. What waits at each one changes. */
export type Scenery = 'ford' | 'stones' | 'pond' | 'orchard' | 'ruins' | 'meadow' | 'hollow' | 'fence'

export interface Place {
  name: string
  scenery: Scenery
  /** How far the road bows up (negative) or down in the middle, in pixels. */
  bend: number
}

export const PLACES: readonly Place[] = [
  { name: 'Old Ford', scenery: 'ford', bend: 0 },
  { name: 'Crow Stones', scenery: 'stones', bend: 14 },
  { name: 'Mill Pond', scenery: 'pond', bend: -14 },
  { name: 'Low Orchard', scenery: 'orchard', bend: 8 },
  { name: 'Quiet Ruins', scenery: 'ruins', bend: -10 },
  { name: 'Long Meadow', scenery: 'meadow', bend: 18 },
  { name: 'Fern Hollow', scenery: 'hollow', bend: -18 },
  { name: 'Broken Fence', scenery: 'fence', bend: 5 },
]
export const LAP_NAMES = ['Morning', 'Afternoon', 'Evening'] as const
export const LAPS = SESSION_LENGTH / PLACES.length

export interface Spot {
  place: Place
  /** Which place on the loop, from 0. */
  stop: number
  lap: number
  /** Colour the whole scene is multiplied by, as red, green and blue from 0 to 255. */
  light: [number, number, number]
}

const LIGHT: readonly [at: number, color: [number, number, number]][] = [
  [0, [255, 236, 208]],
  [0.3, [255, 255, 255]],
  [0.6, [255, 246, 226]],
  [0.8, [255, 206, 160]],
  [1, [184, 156, 204]],
]

function lightAt(t: number): [number, number, number] {
  const i = Math.max(1, LIGHT.findIndex(([at]) => at >= t))
  const [[from, a], [to, b]] = [LIGHT[i - 1], LIGHT[i]]
  const share = (t - from) / (to - from)
  return a.map((v, k) => Math.round(v + (b[k] - v) * share)) as [number, number, number]
}

/** Where on the road an encounter happens, counting encounters from 0. */
export function spotFor(index: number): Spot {
  const stop = index % PLACES.length
  return { place: PLACES[stop], stop, lap: Math.floor(index / PLACES.length), light: lightAt(index / (SESSION_LENGTH - 1)) }
}

/** Middle of the road. It always meets the edges at the same height, so places join up. */
export const roadY = (place: Place, x: number) => Math.round(ROAD_Y + place.bend * Math.sin((Math.PI * x) / WIDTH) ** 2)
