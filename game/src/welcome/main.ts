import { HEIGHT, PROP, WIDTH } from '../play/clearing.ts'
import { STYLE_NAME, type Prop } from '../play/content.ts'
import { createRelic, type Relic } from '../play/relic.ts'
import { PLACES, roadY } from '../play/road.ts'
import { loadCurrent, loadFinished } from '../play/save.ts'
import { el } from '../results/dom.ts'
import { SESSION_LENGTH, nextEncounter, recordOutcome, startSession } from '../rl/session.ts'
import { CHARACTER_TRAIT, type Character, type Trait } from '../rl/traits.ts'
import { drawLand } from '../ui/land.ts'
import { relicCanvas } from '../ui/relic.ts'
import { FOES, PLAYERS, PROPS, rectOn, type Sprite } from '../ui/sprites.ts'

const byId = (id: string) => document.getElementById(id)!

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = el('canvas', { width: String(width), height: String(height) })
  return [canvas, canvas.getContext('2d')!]
}
function bake(sprite: Sprite, mended = false): HTMLCanvasElement {
  const [canvas, ctx] = canvasOf(sprite.width, sprite.height)
  sprite.draw(rectOn(ctx), mended)
  return canvas
}
/** Draws a sprite standing at x, y, the way the game does. */
const stand = (ctx: CanvasRenderingContext2D, image: HTMLCanvasElement, x: number, y: number) =>
  ctx.drawImage(image, Math.round(x - image.width / 2), Math.round(y - image.height * 0.85))

// ---------- the road at the top ----------

/** One stretch per place on the loop. The knight's land and title drift as he goes. */
const STRETCHES: readonly { land: Trait; prop: Prop }[] = [
  { land: 'fight', prop: 'camp' }, { land: 'fight', prop: 'wolf' },
  { land: 'restore', prop: 'bell' }, { land: 'restore', prop: 'tree' },
  { land: 'explore', prop: 'crater' }, { land: 'explore', prop: 'mosaic' },
  { land: 'deal', prop: 'cart' }, { land: 'deal', prop: 'tent' },
]
const SPEED = 34
const LOOP = STRETCHES.length * WIDTH
/** Where on the screen the knight walks. */
const WALKER_X = 190
/** A little nearer the road than in the game, so both fit in a wide, low picture. */
const PROP_Y = PROP.y + 20

function startRoad(): void {
  const ctx = (byId('road') as HTMLCanvasElement).getContext('2d')!
  const tag = byId('tag')
  const knight = bake(PLAYERS.knight)
  const lands = STRETCHES.map(({ land }, i) => {
    const [canvas, c] = canvasOf(WIDTH, HEIGHT)
    drawLand(rectOn(c), PLACES[i], land, 11 + i * 104729)
    return canvas
  })
  const props = STRETCHES.map(({ prop }) => [bake(PROPS[prop]), bake(PROPS[prop], true)])

  const draw = (camera: number) => {
    const first = Math.floor(camera / WIDTH)
    for (const n of [first, first + 1]) {
      const i = n % STRETCHES.length
      const left = Math.round(n * WIDTH - camera)
      ctx.drawImage(lands[i], left, 0)
      stand(ctx, props[i][left + PROP.x < WALKER_X ? 1 : 0], left + PROP.x, PROP_Y)
    }
    const at = camera + WALKER_X
    const stretch = Math.floor(at / WIDTH) % STRETCHES.length
    const step = Math.floor(at / 7) % 2
    stand(ctx, knight, WALKER_X, roadY(PLACES[stretch], at % WIDTH) + 6 - step)
    const { land } = STRETCHES[stretch]
    const title = land === 'fight' ? STYLE_NAME.fight : `${STYLE_NAME.fight}, turning ${STYLE_NAME[land]}`
    if (tag.textContent !== title) tag.textContent = title
  }

  let camera = 40
  draw(camera)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  let last = 0
  let frame = 0
  const tick = (now: number) => {
    // A long gap means the page was hidden. Carry on from the same spot.
    camera = (camera + SPEED * Math.min(0.1, (now - last) / 1000)) % LOOP
    last = now
    draw(camera)
    frame = requestAnimationFrame(tick)
  }
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame)
    if (!entry.isIntersecting) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }).observe(ctx.canvas)
}

// ---------- the name ----------

const LETTERS: Record<string, string[]> = {
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
}
/** The letters follow a gentle bend, like the road. */
function drawName(): void {
  const canvas = byId('wordmark') as HTMLCanvasElement
  const letters = [...'DRIFTBORN'].map((l) => LETTERS[l])
  const width = letters.reduce((sum, l) => sum + l[0].length + 1, -1)
  const bend = 3
  const dot = 4
  canvas.width = width * dot
  canvas.height = (7 + bend) * dot + 1
  const ctx = canvas.getContext('2d')!
  let x = 0
  for (const rows of letters) {
    const middle = x + rows[0].length / 2
    const y = Math.round(bend * Math.sin((Math.PI * middle) / width) ** 2)
    for (const [color, down] of [['#a5483c', 1], ['#f2b64c', 0]] as const) {
      ctx.fillStyle = color
      rows.forEach((row, j) => [...row].forEach((ink, i) => {
        if (ink === '#') ctx.fillRect((x + i) * dot, (y + j) * dot + down, dot, dot)
      }))
    }
    x += rows[0].length + 1
  }
}

// ---------- the four ways ----------

const WAYS: readonly { trait: Trait; name: string; text: string; place: number; prop: Prop; foe?: 'wolf' }[] = [
  { trait: 'fight', name: 'Fight', text: 'Hold off a pack, or step aside when something huge charges.', place: 4, prop: 'den', foe: 'wolf' },
  { trait: 'restore', name: 'Restore', text: 'Mend a cracked bell, wake a garden, calm a frightened animal.', place: 5, prop: 'garden' },
  { trait: 'explore', name: 'Explore', text: 'Follow tracks, dig up mounds, look into the humming cave.', place: 6, prop: 'cave' },
  { trait: 'deal', name: 'Deal', text: 'Read who you are talking to, then be kind, blunt or sly.', place: 3, prop: 'gambler' },
]
function drawWays(): void {
  byId('ways').append(...WAYS.map(({ trait, name, text, place, prop, foe }) => {
    const [land, c] = canvasOf(WIDTH, HEIGHT)
    drawLand(rectOn(c), PLACES[place], trait, 77 + place)
    stand(c, bake(PROPS[prop], true), PROP.x, PROP.y)
    if (foe) for (const [x, y] of [[-46, 24], [46, 20]]) stand(c, bake(FOES[foe]), PROP.x + x, PROP.y + y)
    stand(c, bake(PLAYERS[trait === 'fight' || trait === 'explore' ? 'knight' : 'healer']), PROP.x - 8, PROP.y + 34)
    const [view, ctx] = canvasOf(152, 104)
    ctx.drawImage(land, 76 - PROP.x, 60 - PROP.y)
    view.setAttribute('aria-hidden', 'true')
    return el('li', {}, view, el('h3', {}, name), el('p', {}, text))
  }))
}

// ---------- relics ----------

const EXAMPLES: readonly [character: Character, likes: Trait, nonce: number][] = [
  ['knight', 'restore', 3], ['healer', 'explore', 8], ['knight', 'deal', 21], ['healer', 'fight', 34],
]
/** The relic someone would get who always goes for one trait. */
function exampleRelic([character, likes, nonce]: (typeof EXAMPLES)[number]): Relic {
  const session = startSession({ character, mode: 'natural', seed: nonce * 1009 })
  for (let next = nextEncounter(session); next; next = nextEncounter(session)) {
    const { main, second } = next.encounter
    // They play their part at first, so there is a change for the relic to remember.
    const wants = session.records.length < 5 ? CHARACTER_TRAIT[character] : likes
    const wayUsed = main === wants || second === wants ? wants : null
    recordOutcome(session, { wayUsed, finished: !!wayUsed, activeSeconds: 10, typicalSeconds: 10 })
  }
  return createRelic(session, nonce)
}
function drawRelics(): void {
  const own = loadFinished(localStorage).flatMap((s) => s.relic ?? []).slice(-4).reverse()
  if (own.length) {
    byId('relics-title').textContent = 'What the road has kept for you'
    byId('relics-text').textContent = 'Every walk ends with a relic, drawn from the moment that stood out. Your latest:'
  }
  byId('relics').append(...(own.length ? own : EXAMPLES.map(exampleRelic)).map((relic) =>
    el('li', {}, relicCanvas(relic), el('h3', {}, relic.name), el('p', {}, relic.line))))
}

/** Someone with a half-finished walk most likely wants to go on with it. */
function offerToContinue(): void {
  const saved = loadCurrent(localStorage)
  if (!saved?.session.records.length) return
  byId('actions').replaceChildren(
    el('a', { class: 'go', href: 'play.html#continue' }, `Continue, encounter ${saved.session.records.length + 1} of ${SESSION_LENGTH}`),
    el('a', { href: 'play.html' }, 'Start a new walk'))
}

drawName()
offerToContinue()
startRoad()
drawWays()
drawRelics()
