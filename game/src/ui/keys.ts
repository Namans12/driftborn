import type { Input } from '../play/clearing.ts'

const LEFT = ['ArrowLeft', 'KeyA']
const RIGHT = ['ArrowRight', 'KeyD']
const UP = ['ArrowUp', 'KeyW']
const DOWN = ['ArrowDown', 'KeyS']

export interface Keys {
  /** What the player is doing on this frame. */
  read(): Input
  /** True once for each press of a key. */
  pressed(code: string): boolean
  /** Forget presses that were not used, at the end of a frame. */
  endFrame(): void
}

export function listenForKeys(target: Window): Keys {
  const held = new Set<string>()
  const fresh = new Set<string>()

  target.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    // Leave buttons usable from the keyboard.
    if (e.target instanceof HTMLButtonElement) return
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    if (!e.repeat) fresh.add(e.code)
    held.add(e.code)
  })
  target.addEventListener('keyup', (e) => held.delete(e.code))
  // A key released while the window is in the background never sends keyup.
  target.addEventListener('blur', () => held.clear())

  const any = (codes: string[]) => Number(codes.some((c) => held.has(c)))
  const pressed = (code: string) => fresh.has(code)
  return {
    pressed,
    read: () => ({
      moveX: any(RIGHT) - any(LEFT),
      moveY: any(DOWN) - any(UP),
      choose: pressed('KeyE') ? 0 : pressed('KeyF') ? 1 : null,
      act: pressed('Space'),
      acting: held.has('Space'),
      answer: pressed('Digit1') ? 1 : pressed('Digit2') ? 2 : pressed('Digit3') ? 3 : null,
    }),
    endFrame: () => fresh.clear(),
  }
}
