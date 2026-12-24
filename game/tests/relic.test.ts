import { expect, test } from 'vitest'
import { waysOf } from '../src/play/content.ts'
import { createRelic, isRelic, notableMoment } from '../src/play/relic.ts'
import { MENU, encounterById, type Encounter } from '../src/rl/menu.ts'
import type { Outcome } from '../src/rl/score.ts'
import { nextEncounter, recordOutcome, startSession, type Session } from '../src/rl/session.ts'
import { TRAITS, type Trait } from '../src/rl/traits.ts'
import { botSession } from './helpers.ts'

function play(act: (e: Encounter, i: number) => Partial<Outcome>, seed = 1): Session {
  const s = startSession({ character: 'knight', mode: 'natural', seed })
  for (let next = nextEncounter(s), i = 0; next; next = nextEncounter(s), i++) {
    recordOutcome(s, { wayUsed: null, finished: false, activeSeconds: 5, typicalSeconds: 5, ...act(next.encounter, i) })
  }
  return s
}
const uses = (e: Encounter, t: Trait) => e.main === t || e.second === t

test('the same session and random value always give the same relic', () => {
  const { session } = botSession(1)
  expect(createRelic(session, 5)).toEqual(createRelic(session, 5))
  expect(createRelic(session, 6).art).not.toEqual(createRelic(session, 5).art)
})

test('a relic never looks like one already in this browser', () => {
  const { session } = botSession(2)
  const first = createRelic(session, 9)
  expect(createRelic(session, 9, [first]).art).not.toEqual(first.art)
})

test('2,000 relics are all valid, and almost never alike even without checking', () => {
  const sessions = Array.from({ length: 40 }, (_, i) => botSession(i, { likes: TRAITS[i % 4] }).session)
  const relics = Array.from({ length: 2000 }, (_, i) =>
    createRelic(sessions[i % 40], i))
  expect(relics.every(isRelic)).toBe(true)
  expect(new Set(relics.map((r) => r.art.join())).size).toBeGreaterThan(1960)
  for (const r of relics) expect(r.name + r.line).not.toMatch(/undefined|null/)
})

test('changing style is what the relic remembers', () => {
  const s = play((e) => (uses(e, 'restore') ? { wayUsed: 'restore', finished: true } : {}))
  const moment = notableMoment(s)!
  expect(moment.why).toBe('turned')
  expect(moment.record.outcome.wayUsed).toBe('restore')
  expect(createRelic(s, 1).line).toMatch(/began to call you a Healer/)
})

test('with no change, it remembers the only time a player did something', () => {
  let dealt = false
  const s = play((e) => {
    if (uses(e, 'fight')) return { wayUsed: 'fight', finished: true }
    if (dealt || !uses(e, 'deal')) return {}
    dealt = true
    return { wayUsed: 'deal', finished: true }
  })
  expect(dealt).toBe(true)
  expect(notableMoment(s)).toMatchObject({ why: 'only time', record: { outcome: { wayUsed: 'deal' } } })
  expect(createRelic(s, 1).line).toMatch(/only time you made a deal/)
})

test('walking past everything, or finishing nothing, still earns a relic', () => {
  const nothing = play(() => ({}))
  expect(notableMoment(nothing)).toBeNull()
  expect(createRelic(nothing, 1).line).toMatch(/stopped for nothing/)
  const unfinished = play((e) => ({ wayUsed: e.main }))
  expect(notableMoment(unfinished)!.why).toBe('unfinished')
  expect(createRelic(unfinished, 1).line).toMatch(/left before it was done/)
})

test('every way of solving every encounter has its own words', () => {
  const base = play((e) => (uses(e, 'fight') ? { wayUsed: 'fight', finished: true } : {}))
  const lines = new Set<string>()
  for (const e of MENU) {
    for (const { trait } of waysOf(encounterById(e.id))) {
      const s = structuredClone(base)
      s.records.forEach((r) => { r.outcome = { ...r.outcome, wayUsed: null, finished: false }; r.top = 'fight' })
      s.records[4] = { ...s.records[4], encounterId: e.id, outcome: { ...s.records[4].outcome, wayUsed: trait, finished: true } }
      const { line } = createRelic(s, 1)
      expect(line).not.toMatch(/undefined/)
      lines.add(line)
    }
  }
  expect(lines.size).toBe(24)
})

test('damaged relics are refused', () => {
  const good = createRelic(botSession(3).session, 1)
  expect(isRelic(good)).toBe(true)
  for (const bad of [null, {}, { ...good, name: '' }, { ...good, art: good.art.slice(1) }, { ...good, art: good.art.map(() => 'x') },
    { ...good, colors: { ...good.colors, m: 'url(evil)' } }, { ...good, line: 'a'.repeat(999) }]) {
    expect(isRelic(bad)).toBe(false)
  }
})
