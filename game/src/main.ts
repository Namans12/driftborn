import { createClearing, outcomeOf, step, type Clearing } from './play/clearing.ts'
import { STYLE_NAME, rumourFrom } from './play/content.ts'
import { createRelic } from './play/relic.ts'
import { spotFor } from './play/road.ts'
import { RULES, finishSession, loadCurrent, loadFinished, saveCurrent, type SavedSession } from './play/save.ts'
import { SESSION_LENGTH, SWITCH_AFTER, currentBelief, leaning, nextEncounter, recordOutcome, startSession } from './rl/session.ts'
import { CHARACTER_TRAIT, CHARACTERS } from './rl/traits.ts'
import { createHud } from './ui/hud.ts'
import { listenForKeys } from './ui/keys.ts'
import { startStage } from './ui/stage.ts'

const hud = createHud(document.querySelector<HTMLElement>('#hud')!)
const keys = listenForKeys(window)
const stage = startStage(document.querySelector<HTMLElement>('#stage')!, showMenu, frame)

let current: SavedSession | null = null
let clearing: Clearing | null = null
let panelOpen = false
/** In a Natural session the first press of B only warns, since opening the panel rules the session out. */
let panelWarned = false
/** A question about the last encounter is waiting for an answer. */
let asking = false

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]

function begin(saved: SavedSession): void {
  current = saved
  panelOpen = saved.session.mode === 'switch'
  panelWarned = false
  hud.clearScreen()
  enterNext()
}

function showMenu(): void {
  const saved = loadCurrent(localStorage)
  // The welcome page links here to carry on without the menu.
  const goOn = location.hash === '#continue'
  if (goOn) history.replaceState(null, '', location.pathname)
  if (goOn && saved) return begin(saved)
  const place = saved && `${STYLE_NAME[CHARACTER_TRAIT[saved.session.character]]}, encounter ${saved.session.records.length + 1} of ${SESSION_LENGTH}`
  hud.menu(place, (choice) => begin(choice === 'continue' ? saved! : {
    id: crypto.randomUUID(),
    startedAt: new Date().toISOString(),
    panelSeen: false,
    rules: RULES,
    session: startSession({ ...choice, seed: randomSeed() }),
  }))
}

function save(): void {
  if (current) hud.warning(saveCurrent(localStorage, current) ? null : 'Progress is not being saved')
}

function enterNext(): void {
  const { session } = current!
  const next = nextEncounter(session)
  if (!next) return end()
  save()

  panelWarned = false
  const index = session.records.length
  const seed = (session.seed + index * 7919) >>> 0
  const from = clearing
  clearing = createClearing(next.encounter, seed, {
    telling: next.telling, y: from?.player.y, rumour: rumourFrom(session.records),
  })
  const land = leaning(session.character, session.records)
  const spot = spotFor(index)
  stage.enter(clearing, session.character, spot, land, (session.seed + spot.stop * 104729) >>> 0, !!from)

  const own = CHARACTER_TRAIT[session.character]
  const title = land === own ? STYLE_NAME[own] : `${STYLE_NAME[own]}, turning ${STYLE_NAME[land]}`
  const other = CHARACTERS.find((c) => c !== session.character)!
  const goal = session.mode === 'natural' ? null
    : index < SWITCH_AFTER ? `Play like a ${STYLE_NAME[own]}` : `Now play like a ${STYLE_NAME[CHARACTER_TRAIT[other]]}`
  hud.status(title, spot, goal)
  drawBeliefs()
}

function drawBeliefs(): void {
  const { session } = current!
  if (panelOpen) {
    hud.beliefs(currentBelief(session), session.mode === 'natural' ? 'This session no longer counts in the comparison.' : null)
  } else {
    hud.beliefs(null, panelWarned ? 'Seeing what the game believes can change how you play, so this session would stop counting. Press B again to look.' : null)
  }
}

function togglePanel(): void {
  const mustWarn = current!.session.mode === 'natural' && !current!.panelSeen && !panelWarned
  if (mustWarn) {
    panelWarned = true
  } else {
    panelWarned = false
    panelOpen = !panelOpen
    current!.panelSeen ||= panelOpen
    save()
  }
  drawBeliefs()
}

function ask(): void {
  const last = current!.session.records.at(-1)!
  asking = true
  hud.liked(last.outcome.wayUsed ? 'Did you like that one?' : 'Did that one interest you?')
}

function stopAsking(): void {
  asking = false
  hud.liked(null)
}

function answer(liked: boolean): void {
  current!.session.records.at(-1)!.outcome.liked = liked
  stopAsking()
  // At the ending the session has already been moved to the finished list.
  if (clearing) save()
  else finishSession(localStorage, current!)
}

function end(): void {
  clearing = null
  const saved = current!
  const others = loadFinished(localStorage).flatMap((s) => s.relic ?? [])
  saved.relic = createRelic(saved.session, randomSeed(), others)
  if (!finishSession(localStorage, saved)) hud.warning('This session could not be saved')
  hud.relic(saved.relic, () => hud.ending(saved.id, () => {
    stopAsking()
    current = null
    showMenu()
  }))
}

function frame(seconds: number): void {
  if (current && asking && (keys.pressed('KeyY') || keys.pressed('KeyN'))) answer(keys.pressed('KeyY'))

  if (current && clearing) {
    if (keys.pressed('KeyB')) togglePanel()
    const input = keys.read()
    step(clearing, input, seconds)
    if (input.act && clearing.activity?.trait === 'fight' && !clearing.ended) stage.strike()
    if (asking && clearing.activity) stopAsking()

    if (clearing.left) {
      recordOutcome(current.session, outcomeOf(clearing))
      ask()
      enterNext()
    }
    if (clearing) {
      stage.show(clearing, seconds)
      hud.clearing(clearing)
    }
  }
  keys.endFrame()
}
