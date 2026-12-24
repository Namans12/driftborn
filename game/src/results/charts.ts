import { averageFor, type Comparison } from '../play/analysis.ts'
import { sceneOf } from '../play/content.ts'
import type { SavedSession } from '../play/save.ts'
import { belief, createLearner } from '../rl/learner.ts'
import { SESSION_LENGTH, SWITCH_AFTER, type EncounterRecord, type Source } from '../rl/session.ts'
import { TRAITS, type Trait } from '../rl/traits.ts'
import { atWidth, el, signed, svg } from './dom.ts'

export const TRAIT_NAME: Record<Trait, string> = { fight: 'Fight', restore: 'Restore', explore: 'Explore', deal: 'Deal' }
export const SOURCE_NAME: Record<Source, string> = { rl: 'RL', fixed: 'Fixed menu', random: 'Random' }
const SOURCES: Source[] = ['rl', 'fixed', 'random']
const color = (t: Trait) => `var(--${t})`

export function describe(r: EncounterRecord): string {
  const { wayUsed, finished, activeSeconds } = r.outcome
  if (!wayUsed) return 'Walked past'
  return `${TRAIT_NAME[wayUsed]}, ${finished ? 'finished' : 'not finished'}, ${activeSeconds.toFixed(0)}s`
}

/** Moves a tooltip to x, flipping to the left when it would leave the chart. */
function placeTip(tip: HTMLElement, x: number, width: number): void {
  tip.hidden = false
  const flip = x + 14 + tip.offsetWidth > width
  tip.style.left = `${Math.max(0, flip ? x - 14 - tip.offsetWidth : x + 14)}px`
}

/** What the RL believed (lines), above how engaged the player was (bars, one lane per picker). */
export function sessionChart(saved: SavedSession): HTMLElement {
  const { session } = saved
  const { records } = session
  const start = belief(createLearner(session.character))
  const beliefs = [start, ...records.map((r) => r.belief)]

  const legend = el('div', { class: 'legend' }, ...TRAITS.map((t) =>
    el('span', {}, el('i', { style: `background:${color(t)}` }), TRAIT_NAME[t])))
  const tip = el('div', { class: 'tip', hidden: '' })
  const box = el('div', { class: 'chart' })

  const traitValues = beliefs.flatMap((b) => b.slice(0, TRAITS.length))
  const low = Math.min(-0.5, Math.floor(Math.min(...traitValues) * 2) / 2)
  const high = Math.max(1, Math.ceil(Math.max(...traitValues) * 2) / 2)

  atWidth(box, (width) => {
    const left = 84
    const right = 74
    const top = 12
    const plot = 190
    const laneTop = top + plot + 44
    const laneHeight = 40
    const laneGap = 14
    const bottom = laneTop + 3 * laneHeight + 2 * laneGap
    const step = (width - left - right) / SESSION_LENGTH
    const x = (n: number) => left + n * step
    const y = (v: number) => top + ((high - v) / (high - low)) * plot

    const root = svg('svg', {
      viewBox: `0 0 ${width} ${bottom + 38}`, height: bottom + 38, tabindex: 0, role: 'img',
      'aria-label': 'Beliefs and engagement by encounter. Use the left and right arrow keys to read values. The same data is in the table below.',
    })
    const add = (tag: string, attributes: Record<string, string | number>, text?: string) =>
      root.appendChild(svg(tag, attributes, text))

    for (let v = low; v <= high + 1e-9; v += 0.5) {
      add('line', { x1: left, x2: width - right, y1: y(v), y2: y(v), stroke: v === 0 ? 'var(--axis)' : 'var(--grid)' })
      add('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' }, signed(v, 1))
    }
    if (session.mode === 'switch') {
      const at = x(SWITCH_AFTER + 0.5)
      add('line', { x1: at, x2: at, y1: top, y2: bottom, stroke: 'var(--dim)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' })
      add('text', { x: at + 6, y: top + plot + 18 }, 'Asked to switch')
    }

    TRAITS.forEach((t, i) => {
      const points = beliefs.map((b, n) => `${x(n)},${y(b[i])}`).join(' ')
      add('polyline', { points, fill: 'none', stroke: color(t), 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })
    })
    const last = beliefs.length - 1
    TRAITS.forEach((t, i) =>
      add('circle', { cx: x(last), cy: y(beliefs[last][i]), r: 4, fill: color(t), stroke: 'var(--surface)', 'stroke-width': 2 }))
    const top1 = records.at(-1)!.top
    add('text', { x: x(last) + 10, y: y(beliefs[last][TRAITS.indexOf(top1)]) + 4, class: 'strong' }, TRAIT_NAME[top1])

    const barWidth = Math.min(16, step - 2)
    SOURCES.forEach((source, lane) => {
      const base = laneTop + lane * (laneHeight + laneGap) + laneHeight
      add('line', { x1: left, x2: width - right, y1: base, y2: base, stroke: 'var(--axis)' })
      add('text', { x: left - 8, y: base - 4, 'text-anchor': 'end', class: 'strong' }, SOURCE_NAME[source])
      for (const r of records.filter((r) => r.source === source)) {
        const h = Math.max(3, r.score * laneHeight)
        const bx = x(r.index + 1) - barWidth / 2
        const round = Math.min(4, h, barWidth / 2)
        add('path', {
          d: `M${bx},${base}v${-(h - round)}q0,${-round} ${round},${-round}h${barWidth - 2 * round}q${round},0 ${round},${round}v${h - round}z`,
          fill: r.outcome.wayUsed ? 'var(--engagement)' : 'var(--axis)',
        })
      }
      const average = averageFor(saved, source)
      if (average !== null) add('text', { x: width - right + 18, y: base - 4, class: 'strong' }, average.toFixed(2))
    })
    add('text', { x: width - right + 18, y: laneTop - 12 }, 'Average')

    for (const n of [1, 6, 12, 18, 24]) add('text', { x: x(n), y: bottom + 18, 'text-anchor': 'middle' }, String(n))
    add('text', { x: x(12.5), y: bottom + 34, 'text-anchor': 'middle' }, 'Encounter')

    const cross = add('line', { y1: top, y2: bottom, stroke: 'var(--dim)', visibility: 'hidden' })
    const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden') }
    let at = 0
    const show = (n: number) => {
      at = Math.max(0, Math.min(last, n))
      const r = records[at - 1]
      cross.setAttribute('x1', String(x(at)))
      cross.setAttribute('x2', String(x(at)))
      cross.setAttribute('visibility', 'visible')
      tip.replaceChildren(
        el('b', {}, r ? `${at}. ${sceneOf(r.encounterId, r.telling).title}` : 'Before the first encounter'),
        ...(r ? [
          el('div', {}, `Engagement ${r.score.toFixed(2)}, picked by ${SOURCE_NAME[r.source]}`),
          el('div', { class: 'dim' }, describe(r)),
        ] : []),
        ...TRAITS.map((t, i) => el('div', { class: 'key' },
          el('i', { style: `background:${color(t)}` }), el('span', {}, signed(beliefs[at][i])), el('span', { class: 'dim' }, TRAIT_NAME[t]))),
      )
      placeTip(tip, x(at), width)
    }
    root.addEventListener('pointermove', (e) => {
      show(Math.round((e.clientX - root.getBoundingClientRect().left - left) / step))
    })
    root.addEventListener('pointerleave', hide)
    root.addEventListener('focus', () => { if (root.matches(':focus-visible')) show(at) })
    root.addEventListener('blur', hide)
    root.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      show(at + (e.key === 'ArrowRight' ? 1 : -1))
    })
    tip.hidden = true
    box.replaceChildren(root, tip)
  })
  return el('div', {}, legend, box)
}

/** One dot per session, with the average and its range, on either side of "no difference". */
export function gainChart(comparisons: Comparison[], labels: string[]): HTMLElement {
  const tip = el('div', { class: 'tip', hidden: '' })
  const box = el('div', { class: 'chart' })
  const widest = Math.max(0.25, ...comparisons.flatMap((c) => c.gains.map(Math.abs)))
  const limit = Math.ceil(widest * 4) / 4

  atWidth(box, (width) => {
    const left = 128
    const right = 56
    const rowHeight = 46
    const bottom = 8 + comparisons.length * rowHeight
    const x = (v: number) => left + ((v + limit) / (2 * limit)) * (width - left - right)
    const root = svg('svg', {
      viewBox: `0 0 ${width} ${bottom + 40}`, height: bottom + 40, role: 'img',
      'aria-label': 'Engagement gain of RL picks over random picks and over the fixed menu, per session. The same data is in the table of sessions.',
    })
    const add = (tag: string, attributes: Record<string, string | number>, text?: string) =>
      root.appendChild(svg(tag, attributes, text))

    const crowded = x(0.25) - x(0) < 48
    for (let v = -limit; v <= limit + 1e-9; v += 0.25) {
      add('line', { x1: x(v), x2: x(v), y1: 8, y2: bottom, stroke: v === 0 ? 'var(--dim)' : 'var(--grid)' })
      if (!crowded || v === 0 || Math.abs(v) === limit) {
        add('text', { x: x(v), y: bottom + 16, 'text-anchor': 'middle' }, signed(v))
      }
    }
    add('text', { x: x(0) - 8, y: bottom + 34, 'text-anchor': 'end' }, '← other better')
    add('text', { x: x(0) + 8, y: bottom + 34 }, 'RL better →')

    comparisons.forEach((c, i) => {
      const y = 8 + (i + 0.5) * rowHeight
      add('text', { x: 0, y: y + 4, class: 'strong' }, c.over === 'random' ? 'Over random' : 'Over fixed menu')
      c.gains.forEach((gain, n) => {
        add('circle', { cx: x(gain), cy: y, r: 4, fill: 'var(--dim)', 'fill-opacity': 0.45 })
        const target = add('circle', { cx: x(gain), cy: y, r: 12, fill: 'transparent' })
        target.addEventListener('pointerenter', () => {
          tip.replaceChildren(el('b', {}, signed(gain)), el('div', { class: 'dim' }, labels[n]))
          tip.style.top = `${y + 14}px`
          placeTip(tip, x(gain), width)
        })
        target.addEventListener('pointerleave', () => { tip.hidden = true })
      })
      if (c.range) {
        add('line', { x1: x(c.range.low), x2: x(c.range.high), y1: y, y2: y, stroke: 'var(--engagement)', 'stroke-width': 2, 'stroke-linecap': 'round', 'pointer-events': 'none' })
      }
      if (c.average !== null) {
        add('circle', { cx: x(c.average), cy: y, r: 6, fill: 'var(--engagement)', stroke: 'var(--surface)', 'stroke-width': 2, 'pointer-events': 'none' })
        add('text', { x: width - right + 10, y: y + 4, class: 'strong' }, signed(c.average))
      }
    })
    tip.hidden = true
    box.replaceChildren(root, tip)
  })
  return box
}
