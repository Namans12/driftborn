import { RELIC_SIZE, type Relic } from '../play/relic.ts'

export function relicCanvas(relic: Relic): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = RELIC_SIZE
  canvas.className = 'relic'
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', relic.name)
  const ctx = canvas.getContext('2d')!
  relic.art.forEach((row, y) => [...row].forEach((ink, x) => {
    if (ink === '.') return
    ctx.fillStyle = relic.colors[ink as keyof Relic['colors']]
    ctx.fillRect(x, y, 1, 1)
  }))
  return canvas
}
