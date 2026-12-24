import Phaser from 'phaser'
import { FOE_COUNT, HEIGHT, HIDDEN_COUNT, PROP, REACH, WIDTH, canChoose, mood, warmth, type Clearing } from '../play/clearing.ts'
import { SCENES } from '../play/content.ts'
import { PLACES, type Spot } from '../play/road.ts'
import { CHARACTERS, type Character, type Trait } from '../rl/traits.ts'
import { drawLand } from './land.ts'
import { FOES, FOUND, PLAYERS, PROPS, rectOn, type Sprite } from './sprites.ts'

const SLIDE_SECONDS = 0.6

/** Draws whatever clearing it is given. It holds no rules of its own. */
export class Stage extends Phaser.Scene {
  private onFrame: (seconds: number) => void
  private onReady: () => void
  private player!: Phaser.GameObjects.Image
  private prop!: Phaser.GameObjects.Image
  private foes: Phaser.GameObjects.Image[] = []
  private finds: Phaser.GameObjects.Image[] = []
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
    this.oldFinds = this.finds.map((image) => image.setX(image.x - WIDTH))
    this.finds = []
  }

  /** `walkedIn` slides over from the place before. The land seed should be the same on every lap. */
  enter(clearing: Clearing, character: Character, spot: Spot, land: Trait, landSeed: number, walkedIn: boolean): void {
    const scene = SCENES[clearing.encounter.id]
    for (const image of this.oldFinds) image.destroy()
    this.oldFinds = []
    this.slide = walkedIn && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0
    if (this.slide) this.keepOldPlace()
    this.drawLand(spot, land, landSeed)
    this.light.setFillStyle(Phaser.Display.Color.GetColor(...spot.light))
    this.prop.setTexture(`prop-${scene.prop}`).setVisible(true).setDepth(PROP.y)
    this.player.setTexture(`player-${character}`).setVisible(true)
    this.lastX = clearing.player.x
    for (const image of [...this.foes, ...this.finds]) image.destroy()
    this.foes = Array.from({ length: FOE_COUNT }, () => this.add.image(0, 0, `foe-${scene.foe}`).setOrigin(0.5, 0.85).setVisible(false))
    this.finds = Array.from({ length: HIDDEN_COUNT }, () => this.add.image(0, 0, 'found').setVisible(false))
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
    const hurt = activity?.trait === 'fight' && !ended && activity.hurtWait > 0.7 && activity.hearts < 3
    this.player.setAlpha(hurt ? 0.45 : 1)

    if (ended === 'finished' && activity?.trait === 'restore') {
      this.prop.setTexture(`prop-${SCENES[clearing.encounter.id].prop}-mended`)
    }

    this.marks.clear()
    // Above the evening light, so the ring is as easy to read on every lap.
    this.marks.setDepth(400)
    if (canChoose(clearing)) this.ring(0xf4ecd8, 1)

    this.foes.forEach((image, i) => {
      const foe = activity?.trait === 'fight' && !ended ? activity.foes[i] : undefined
      image.setVisible(!!foe)
      if (!foe) return
      image.setPosition(Math.round(foe.x), Math.round(foe.y)).setDepth(foe.y).setFlipX(player.x < foe.x)
      image.setAlpha(foe.stunned > 0 ? 0.6 : 1)
    })

    if (activity?.trait === 'restore' && !ended) {
      this.ring({ calm: 0x7fce7a, warning: 0xf2b64c, flare: 0xe4574a }[mood(activity.clock)], 2)
    }

    this.finds.forEach((image, i) => {
      const thing = activity?.trait === 'explore' ? activity.hidden[i] : undefined
      image.setVisible(!!thing?.found)
      if (thing) image.setPosition(Math.round(thing.x), Math.round(thing.y)).setDepth(thing.y)
    })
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
