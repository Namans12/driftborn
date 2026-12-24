import Phaser from 'phaser'
import { FOE_COUNT, HEIGHT, HIDDEN_COUNT, PROP, REACH, WIDTH, canChoose, mood, warmth, type Clearing } from '../play/clearing.ts'
import { SCENES } from '../play/content.ts'
import { CHARACTERS, type Character, type Trait } from '../rl/traits.ts'
import { FOES, FOUND, PLAYERS, PROPS, drawGround, rectOn, type Sprite } from './sprites.ts'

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
    this.drawGround('restore', 1)

    this.add.image(0, 0, 'ground').setOrigin(0)
    this.marks = this.add.graphics().setDepth(5)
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

  private drawGround(trait: Trait, seed: number): void {
    const texture = this.textures.get('ground') as Phaser.Textures.CanvasTexture
    drawGround(rectOn(texture.context), trait, seed)
    texture.refresh()
  }

  enter(clearing: Clearing, character: Character, land: Trait, seed: number): void {
    const scene = SCENES[clearing.encounter.id]
    this.drawGround(land, seed)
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
    this.player.setPosition(Math.round(player.x), Math.round(player.y)).setDepth(player.y)
    if (Math.abs(player.x - this.lastX) > 0.01) this.player.setFlipX(player.x < this.lastX)
    this.lastX = player.x
    const hurt = activity?.trait === 'fight' && !ended && activity.hurtWait > 0.7 && activity.hearts < 3
    this.player.setAlpha(hurt ? 0.45 : 1)

    if (ended === 'finished' && activity?.trait === 'restore') {
      this.prop.setTexture(`prop-${SCENES[clearing.encounter.id].prop}-mended`)
    }

    this.marks.clear()
    this.marks.setDepth(PROP.y - 1)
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
      this.marks.setDepth(400)
      this.marks.fillStyle(near === 'hot' ? 0xf2704c : 0xf2b64c, 1)
      this.marks.fillRect(Math.round(player.x) - 1, Math.round(player.y) - 27, 3, 5)
      this.marks.fillRect(Math.round(player.x) - 1, Math.round(player.y) - 21, 3, 2)
    }

    this.swing = Math.max(0, this.swing - seconds)
    if (this.swing > 0) {
      this.marks.setDepth(400)
      this.marks.lineStyle(2, 0xffffff, 0.9)
      this.marks.strokeCircle(player.x, player.y - 6, 32 * (1 - this.swing / 0.3))
    }
  }

  private ring(color: number, width: number): void {
    this.marks.lineStyle(width, color, 0.75)
    this.marks.strokeEllipse(PROP.x, PROP.y, REACH * 2, REACH * 1.5)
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
