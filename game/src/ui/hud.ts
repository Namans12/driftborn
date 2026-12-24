import { BAND, HEARTS, TIMING_HITS, bruteMood, canChoose, markerAt, mood, warmth, type Clearing } from '../play/clearing.ts'
import { sceneOf, waysOf } from '../play/content.ts'
import type { Relic } from '../play/relic.ts'
import { LAPS, LAP_NAMES, PLACES, type Spot } from '../play/road.ts'
import { MOST_TRUST, REACTION } from '../play/talk.ts'
import type { Mode } from '../rl/session.ts'
import { CHARACTERS, TRAITS, type Character, type Trait } from '../rl/traits.ts'
import { relicCanvas } from './relic.ts'

/** All text and menus, as HTML over the canvas. */
const CHARACTER_TEXT: Record<Character, { name: string; line: string }> = {
  knight: { name: 'Knight', line: 'Protects what is in danger' },
  healer: { name: 'Healer', line: 'Restores what is broken' },
}
const TRAIT_NAME: Record<Trait, string> = { fight: 'Fight', restore: 'Restore', explore: 'Explore', deal: 'Deal' }

const key = (k: string) => `<kbd>${k}</kbd>`

export interface Hud {
  menu(canContinue: string | null, choose: (c: { character: Character; mode: Mode } | 'continue') => void): void
  relic(relic: Relic, next: () => void): void
  ending(sessionId: string, again: () => void): void
  clearScreen(): void
  status(title: string, spot: Spot, goal: string | null): void
  clearing(c: Clearing): void
  liked(question: string | null): void
  /** With no values, shows only the note. With neither, hides the panel. */
  beliefs(values: readonly number[] | null, note: string | null): void
  warning(text: string | null): void
}

/** The loop seen from above, walked clockwise. Places already passed on this lap are filled in. */
function loopMap(stop: number): string {
  const dots = PLACES.map((_, i) => {
    const angle = Math.PI + (i / PLACES.length) * 2 * Math.PI
    const kind = i === stop ? 'here' : i < stop ? 'passed' : ''
    return `<circle class="${kind}" cx="${(24 + 19 * Math.cos(angle)).toFixed(1)}" cy="${(15 + 10 * Math.sin(angle)).toFixed(1)}" r="${i === stop ? 4 : 2.4}"/>`
  })
  return `<svg class="loop" viewBox="0 0 48 30" role="img" aria-label="Place ${stop + 1} of ${PLACES.length} on the loop">
    <ellipse cx="24" cy="15" rx="19" ry="10"/>${dots.join('')}</svg>`
}

export function createHud(root: HTMLElement): Hud {
  root.innerHTML = `
    <div class="corner left box" data-status hidden></div>
    <div class="corner right box" data-place hidden></div>
    <div class="scene box" data-scene hidden></div>
    <div class="beliefs box" data-beliefs hidden></div>
    <div class="liked box" data-liked hidden></div>
    <div class="prompt box" data-prompt aria-live="polite" hidden></div>
    <div class="screen" data-screen hidden></div>`
  const part = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!
  const parts = {
    status: part('status'), place: part('place'), scene: part('scene'), beliefs: part('beliefs'),
    liked: part('liked'), prompt: part('prompt'), screen: part('screen'),
  }
  const shown = new Map<HTMLElement, string>()
  /** Only touches the page when something changed, since this runs every frame. */
  const set = (el: HTMLElement, html: string | null) => {
    if (shown.get(el) === (html ?? '')) return
    shown.set(el, html ?? '')
    el.innerHTML = html ?? ''
    el.hidden = html === null
  }
  let warningText: string | null = null
  let placeText = ''
  const drawPlace = () => set(parts.place, placeText + (warningText ? `<span class="goal">${warningText}</span>` : ''))

  return {
    menu(canContinue, choose) {
      for (const el of [parts.status, parts.place]) set(el, null)
      let character: Character = 'knight'
      let mode: Mode = 'natural'
      const draw = (focus?: string) => {
        const pick = (kind: string, value: string, on: boolean, name: string, line: string) =>
          `<button data-${kind}="${value}" aria-pressed="${on}">${name}<small>${line}</small></button>`
        set(parts.screen, `
          <h1>Driftborn</h1>
          <p>A road that learns who you are. Stop for what interests you and walk past what doesn't.</p>
          <div class="choices">${CHARACTERS.map((c) =>
            pick('character', c, c === character, CHARACTER_TEXT[c].name, CHARACTER_TEXT[c].line)).join('')}</div>
          <div class="choices">
            ${pick('mode', 'natural', mode === 'natural', 'Natural', 'Play however you like')}
            ${pick('mode', 'switch', mode === 'switch', 'Switch test', 'Change your style halfway')}
          </div>
          <div class="choices">
            <button class="go" data-go>Start</button>
            ${canContinue ? `<button data-continue>Continue<small>${canContinue}</small></button>` : ''}
            <a href="results.html">Results</a>
            <a href="./">Welcome page</a>
          </div>
          <p>Arrows or WASD to walk. ${key('E')} ${key('F')} choose. ${key('Space')} act.</p>`)
        if (focus) parts.screen.querySelector<HTMLElement>(focus)?.focus()
      }
      parts.screen.onclick = (e) => {
        const button = (e.target as Element).closest('button')
        if (!button) return
        const { character: c, mode: m } = button.dataset
        if (c) { character = c as Character; draw(`[data-character="${c}"]`) }
        else if (m) { mode = m as Mode; draw(`[data-mode="${m}"]`) }
        else choose('continue' in button.dataset ? 'continue' : { character, mode })
      }
      draw()
    },

    relic(relic, next) {
      for (const el of [parts.scene, parts.prompt, parts.beliefs]) set(el, null)
      set(parts.screen, `
        <p>The road kept something for you</p>
        <div class="glow" data-relic></div>
        <h1 class="name">${relic.name}</h1>
        <p>${relic.line}</p>
        <div class="choices"><button class="go" data-next>Take it</button></div>`)
      part('relic').append(relicCanvas(relic))
      parts.screen.onclick = (e) => {
        if ((e.target as Element).closest('button')) next()
      }
    },

    ending(sessionId, again) {
      set(parts.screen, `
        <h1>Thanks for playing</h1>
        <p>More coming soon.</p>
        <div class="choices"><a class="go" href="results.html#${encodeURIComponent(sessionId)}">See how the RL did</a>
          <button data-again>Play again</button></div>`)
      parts.screen.onclick = (e) => {
        if ((e.target as Element).closest('button')) again()
      }
    },

    clearScreen() {
      ;(document.activeElement as HTMLElement | null)?.blur()
      set(parts.screen, null)
    },

    status(title, spot, goal) {
      set(parts.status, `${title}${goal ? `<br><span class="goal">${goal}</span>` : ''}`)
      placeText = `${loopMap(spot.stop)}<span>${spot.place.name}<small>${LAP_NAMES[spot.lap]}, lap ${spot.lap + 1} of ${LAPS}</small></span>`
      drawPlace()
    },

    clearing(c) {
      const scene = sceneOf(c.encounter.id, c.telling)
      set(parts.scene, `<b>${scene.title}</b><span>${scene.intro}</span>`)
      set(parts.prompt, promptFor(c))
    },

    liked(question) {
      set(parts.liked, question && `${question}<br>${key('Y')}yes &nbsp; ${key('N')}no`)
    },

    beliefs(values, note) {
      if (!values) return set(parts.beliefs, note)
      const best = Math.max(...values.slice(0, TRAITS.length))
      const rows = TRAITS.map((t, i) => {
        const v = Math.max(-1.2, Math.min(1.2, values[i]))
        const width = (Math.abs(v) / 2.4) * 100
        return `<div class="row ${values[i] === best ? 'top' : ''}"><span>${TRAIT_NAME[t]}</span>
          <span class="bar"><i style="left:${v < 0 ? 50 - width : 50}%;width:${width}%"></i></span>
          <span class="value">${values[i] < 0 ? '−' : '+'}${Math.abs(values[i]).toFixed(1)}</span></div>`
      })
      set(parts.beliefs, `<b>What the game believes</b>${rows.join('')}${note ? `<p>${note}</p>` : ''}`)
    },

    warning(text) {
      warningText = text
      drawPlace()
    },
  }
}

function promptFor(c: Clearing): string {
  const { activity: a, ended } = c
  if (ended) return `${endingFor(c)}<div class="hint">Follow the road east →</div>`
  if (!a) {
    if (!canChoose(c)) return '<span class="hint">Walk up to it, or follow the road east →</span>'
    const [e, f] = waysOf(c.encounter, c.telling)
    return `<div class="options"><span>${key('E')}${e.label}</span><span>${key('F')}${f.label}</span></div>`
  }
  switch (a.style) {
    case 'pack': case 'brute': case 'swift': {
      const advice = {
        pack: 'Strike when they are close, then step back',
        brute: bruteMood(a.clock) === 'walking' ? 'Strike it, then keep moving' : 'It is about to charge. Step aside!',
        swift: 'They are fast, but one hit is enough',
      }[a.style]
      return `${key('Space')}${advice} &nbsp; ${'♥'.repeat(a.hearts)}${'♡'.repeat(HEARTS - a.hearts)}`
    }
    case 'rhythm': {
      const now = mood(a.clock)
      const text = now === 'calm' ? 'Hold while the ring is green' : now === 'warning' ? 'Get ready to let go' : 'Let go!'
      return `${key('Space')}${text}<div class="meter ${now}"><i style="width:${Math.round(a.progress * 100)}%"></i></div>`
    }
    case 'rounds': {
      const done = a.spots.filter((s) => s.progress === 1).length
      return `${key('Space')}Stand in each circle and hold. ${done} of ${a.spots.length} done`
    }
    case 'timing': {
      const text = a.last === 'miss' ? 'Too soon or too late. Try again' : 'Press when the marker is in the light'
      return `${key('Space')}${text} &nbsp; ${'●'.repeat(a.hits)}${'○'.repeat(TIMING_HITS - a.hits)}
        <div class="meter track"><i style="left:${percent(a.band - BAND / 2)};width:${percent(BAND)}"></i><b style="left:${percent(markerAt(a.clock))}"></b></div>`
    }
    case 'scattered': return `Search on foot. Found ${foundOf(a.hidden)}. You are ${warmth(c)}.`
    case 'trail': return `Follow the tracks. Found ${foundOf(a.hidden)}.`
    case 'mounds': {
      const checked = a.mounds.some((m) => m.checked)
      return `${a.clue && checked ? `Something lies to the ${a.clue}.` : 'Walk over the mounds to dig.'} Found ${foundOf(a.hidden)}.`
    }
    case 'talk': return talkPrompt(c, a)
  }
}

const percent = (share: number) => `${(100 * share).toFixed(1)}%`
const foundOf = (hidden: { found: boolean }[]) => `${hidden.filter((h) => h.found).length} of ${hidden.length}`

function endingFor(c: Clearing): string {
  const { activity: a, ended } = c
  if (a?.style === 'talk') {
    const { talk } = sceneOf(c.encounter.id, c.telling).ways.deal!
    return a.terms ? talk[a.terms] : 'You leave the talk there.'
  }
  const way = waysOf(c.encounter, c.telling).find((w) => w.trait === a?.trait)
  return ended === 'finished' && way && way.trait !== 'deal' ? way.done : 'You are driven back to the road.'
}

function talkPrompt(c: Clearing, a: Extract<NonNullable<Clearing['activity']>, { style: 'talk' }>): string {
  const { talk } = sceneOf(c.encounter.id, c.telling).ways.deal!
  const now = talk.exchanges[a.exchange]
  const before = a.last ? `<div class="hint">${REACTION[talk.temper][a.last]}</div>`
    : c.rumour ? `<div>“I heard you ${c.rumour}.”</div>` : ''
  const answers = a.order.map((tone, i) => `<div>${key(String(i + 1))}${now[tone]}</div>`).join('')
  return `<div class="talk">${before}<div class="says">“${now.says}”</div>${answers}
    <div class="hint">Trust ${'●'.repeat(a.trust)}${'○'.repeat(MOST_TRUST - a.trust)}</div></div>`
}
