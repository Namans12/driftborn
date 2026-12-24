import Phaser from 'phaser'
import {
  HEARTS, HEIGHT, MOST_FOES, MOST_HIDDEN, MOST_MOUNDS, PROP, REACH, SPOT_REACH, WIDTH,
  bruteMood, canChoose, mood, nextOnTrail, warmth, type Clearing, type Point,
} from '../play/clearing.ts'
import { sceneOf } from '../play/content.ts'
import { PLACES, type Spot } from '../play/road.ts'
import { CHARACTERS, type Character, type Trait } from '../rl/traits.ts'
import { drawLand } from './land.ts'
import { FOES, FOUND, MOUND, PLAYERS, PROPS, rectOn, type Sprite } from './sprites.ts'

const SLIDE_SECONDS = 0.6

/** Draws whatever clearing it is given. It holds no rules of its own. */
export class Stage extends Phaser.Scene {
  private onFrame: (seconds: number) => void
  private onReady: () => void
  private player!: Phaser.GameObjects.Image
  private prop!: Phaser.GameObjects.Image
  private foes: Phaser.GameObjects.Image[] = []
  private finds: Phaser.GameObjects.Image[] = []
  private mounds: Phaser.GameObjects.Image[] = []
  private marks!: Phaser.GameObjects.Graphics
  private swing = 0
  private lastX = 0
  /** The place just left, which slides away to the left. */
  private oldProp!: Phaser.GameObjects.Image
  private oldFinds: Phaser.GameObjects.Image[] = []
  private light!: Phaser.GameObjects.Rectangle
  /** 1 while still looking at the old place, 0 once the new one fills the screen. */
  private slide = 0

  constructor(onReady: () => void, onFrame: (seconds: number) => void) {
    super('stage')
    this.onReady = onReady
    this.onFrame = onFrame
  }

  create(): void {
    for (const c of CHARACTERS) this.bake(`player-${c}`, PLAYERS[c])
    for (const [name, s] of Object.entries(FOES)) this.bake(`foe-${name}`, s)
    for (const [name, s] of Object.entries(PROPS)) {
      this.bake(`prop-${name}`, s)
      this.bake(`prop-${name}-mended`, { ...s, draw: (r) => s.draw(r, true) })
    }
    this.bake('found', FOUND)
    this.bake('mound', MOUND)
    this.textures.createCanvas('ground', WIDTH, HEIGHT)
    this.textures.createCanvas('ground-old', WIDTH, HEIGHT)
    this.drawLand({ place: PLACES[0] }, 'restore', 1)

    this.add.image(0, 0, 'ground').setOrigin(0)
    this.add.image(-WIDTH, 0, 'ground-old').setOrigin(0)
    this.oldProp = this.add.image(PROP.x - WIDTH, PROP.y, 'prop-well').setOrigin(0.5, 0.75).setVisible(false)
    // Under the hints drawn at depth 400, so those stay bright in the evening.
    this.light = this.add.rectangle(0, 0, WIDTH, HEIGHT, 0xffffff).setOrigin(0).setScrollFactor(0).setDepth(350)
      .setBlendMode(Phaser.BlendModes.MULTIPLY)
    this.marks = this.add.graphics()
    this.prop = this.add.image(PROP.x, PROP.y, 'prop-well').setOrigin(0.5, 0.75).setVisible(false)
    this.player = this.add.image(0, 0, 'player-knight').setOrigin(0.5, 0.85).setVisible(false)
    this.onReady()
  }

  update(_time: number, milliseconds: number): void {
    this.onFrame(milliseconds / 1000)
  }

  private bake(key: string, sprite: Sprite): void {
    const texture = this.textures.createCanvas(key, sprite.width, sprite.height)!
    sprite.draw(rectOn(texture.context))
    texture.refresh()
  }

  private drawLand({ place }: Pick<Spot, 'place'>, trait: Trait, seed: number): void {
    const texture = this.textures.get('ground') as Phaser.Textures.CanvasTexture
    drawLand(rectOn(texture.context), place, trait, seed)
    texture.refresh()
  }

  private keepOldPlace(): void {
    const old = this.textures.get('ground-old') as Phaser.Textures.CanvasTexture
    old.context.drawImage((this.textures.get('ground') as Phaser.Textures.CanvasTexture).getSourceImage() as HTMLCanvasElement, 0, 0)
    old.refresh()
    this.oldProp.setTexture(this.prop.texture.key).setVisible(true).setDepth(PROP.y)
    this.oldFinds = [...this.finds, ...this.mounds].map((image) => image.setX(image.x - WIDTH))
    this.finds = []
    this.mounds = []
  }

  /** `walkedIn` slides over from the place before. The land seed should be the same on every lap. */
  enter(clearing: Clearing, character: Character, spot: Spot, land: Trait, landSeed: number, walkedIn: boolean): void {
    const scene = sceneOf(clearing.encounter.id, clearing.telling)
    for (const image of this.oldFinds) image.destroy()
    this.oldFinds = []
    this.slide = walkedIn && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0
    if (this.slide) this.keepOldPlace()
    this.drawLand(spot, land, landSeed)
    this.light.setFillStyle(Phaser.Display.Color.GetColor(...spot.light))
    this.prop.setTexture(`prop-${scene.prop}`).setVisible(true).setDepth(PROP.y)
    this.player.setTexture(`player-${character}`).setVisible(true)
    this.lastX = clearing.player.x
    for (const image of [...this.foes, ...this.finds, ...this.mounds]) image.destroy()
    const pool = (count: number, texture: string) =>
      Array.from({ length: count }, () => this.add.image(0, 0, texture).setVisible(false))
    this.foes = scene.foe ? pool(MOST_FOES, `foe-${scene.foe}`).map((image) => image.setOrigin(0.5, 0.85)) : []
    this.finds = pool(MOST_HIDDEN, 'found')
    this.mounds = pool(MOST_MOUNDS, 'mound')
  }

  strike(): void {
    this.swing = 0.14
  }

  show(clearing: Clearing, seconds: number): void {
    const { player, activity, ended } = clearing
    this.slide = Math.max(0, this.slide - seconds / SLIDE_SECONDS)
    this.cameras.main.scrollX = Math.round(-WIDTH * this.slide ** 2)
    this.player.setPosition(Math.round(player.x), Math.round(player.y)).setDepth(player.y)
    if (Math.abs(player.x - this.lastX) > 0.01) this.player.setFlipX(player.x < this.lastX)
    this.lastX = player.x
    const hurt = activity?.trait === 'fight' && !ended && activity.hurtWait > 0.7 && activity.hearts < HEARTS
    this.player.setAlpha(hurt ? 0.45 : 1)

    if (ended === 'finished' && activity?.trait === 'restore') {
      this.prop.setTexture(`prop-${sceneOf(clearing.encounter.id, clearing.telling).prop}-mended`)
    }

    this.marks.clear()
    // Above the evening light, so the ring is as easy to read on every lap.
    this.marks.setDepth(400)
    if (canChoose(clearing)) this.ring(0xf4ecd8, 1)

    const brute = activity?.style === 'brute' && !ended ? bruteMood(activity.clock) : null
    this.foes.forEach((image, i) => {
      const foe = activity?.trait === 'fight' && !ended ? activity.foes[i] : undefined
      image.setVisible(!!foe)
      if (!foe) return
      image.setPosition(Math.round(foe.x), Math.round(foe.y)).setDepth(foe.y).setFlipX(player.x < foe.x)
      image.setAlpha(foe.stunned > 0 ? 0.6 : 1).setScale(brute ? 1.8 : activity?.style === 'swift' ? 0.85 : 1)
    })

    if (brute === 'winding up' && activity?.style === 'brute') {
      const { x, y } = activity.foes[0]
      this.marks.fillStyle(0xe4574a, 1).fillRect(Math.round(x) - 2, Math.round(y) - 48, 4, 9).fillRect(Math.round(x) - 2, Math.round(y) - 37, 4, 4)
    }

    if (!ended && activity?.style === 'rhythm') {
      this.ring({ calm: 0x7fce7a, warning: 0xf2b64c, flare: 0xe4574a }[mood(activity.clock)], 2)
    } else if (!ended && activity?.style === 'rounds') {
      for (const spot of activity.spots) this.dial(spot, spot.progress)
    }

    this.finds.forEach((image, i) => {
      const thing = activity?.trait === 'explore' ? activity.hidden[i] : undefined
      image.setVisible(!!thing?.found)
      if (thing) image.setPosition(Math.round(thing.x), Math.round(thing.y)).setDepth(thing.y)
    })
    this.mounds.forEach((image, i) => {
      const mound = activity?.style === 'mounds' ? activity.mounds[i] : undefined
      image.setVisible(!!mound)
      if (mound) image.setPosition(mound.x, mound.y + 2).setDepth(mound.y - 1).setAlpha(mound.checked ? 0.35 : 1)
    })
    if (!ended && activity?.style === 'trail') {
      const next = nextOnTrail(activity.hidden)
      const from = activity.hidden.filter((h) => h.found).at(-1) ?? PROP
      if (next) this.tracks(from, next)
    }
    const near = warmth(clearing)
    if (near && near !== 'cold') {
      this.marks.fillStyle(near === 'hot' ? 0xf2704c : 0xf2b64c, 1)
      this.marks.fillRect(Math.round(player.x) - 1, Math.round(player.y) - 27, 3, 5)
      this.marks.fillRect(Math.round(player.x) - 1, Math.round(player.y) - 21, 3, 2)
    }

    this.swing = Math.max(0, this.swing - seconds)
    if (this.swing > 0) {
      this.marks.lineStyle(2, 0xffffff, 0.9)
      this.marks.strokeCircle(player.x, player.y - 6, 32 * (1 - this.swing / 0.3))
    }
  }

  /** Footprints that fade out before the thing they lead to. */
  private tracks(from: Point, to: Point): void {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length]
    for (let d = 16, side = 1; d < length * 0.62; d += 9, side = -side) {
      this.marks.fillStyle(0x2a2233, 0.95 * (1 - d / length))
      this.marks.fillRect(Math.round(from.x + ux * d - uy * 3 * side) - 1, Math.round(from.y + uy * d + ux * 3 * side) - 1, 3, 3)
    }
  }

  /** A small ring that fills up. */
  private dial({ x, y }: Point, progress: number): void {
    this.marks.fillStyle(0x14121b, 0.35).fillCircle(x, y, SPOT_REACH)
    this.marks.lineStyle(2, progress === 1 ? 0x7fce7a : 0xf4ecd8, 0.9).strokeCircle(x, y, SPOT_REACH)
    if (progress > 0) this.marks.fillStyle(0x7fce7a, 0.8).fillCircle(x, y, (SPOT_REACH - 2) * progress)
  }

  private ring(color: number, width: number): void {
    for (const [w, c, alpha] of [[width + 2, 0x14121b, 0.35], [width, color, 0.9]]) {
      this.marks.lineStyle(w, c, alpha)
      this.marks.strokeEllipse(PROP.x, PROP.y, REACH * 2, REACH * 1.5)
    }
  }
}

export function startStage(parent: HTMLElement, onReady: () => void, onFrame: (seconds: number) => void): Stage {
  const stage = new Stage(onReady, onFrame)
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: WIDTH,
    height: HEIGHT,
    pixelArt: true,
    banner: false,
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false },
    scene: stage,
  })
  return stage
}
