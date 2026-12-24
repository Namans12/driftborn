import { expect, test } from 'vitest'
import {
  finishSession, importFile, isSaved, loadCurrent, loadFinished, saveCurrent, toFile, type SavedSession,
} from '../src/play/save.ts'
import { createRelic } from '../src/play/relic.ts'
import { nextEncounter, startSession } from '../src/rl/session.ts'
import { botSession } from './helpers.ts'

function fakeStore(full = false) {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('QuotaExceededError')
      data.set(k, v)
    },
    removeItem: (k: string) => void data.delete(k),
  }
}
const saved = (id = 'a'): SavedSession => {
  const session = startSession({ character: 'knight', mode: 'natural', seed: 1 })
  nextEncounter(session)
  return { id, startedAt: '2026-12-24T00:00:00Z', panelSeen: false, session }
}

test('a saved session comes back with the same waiting encounter', () => {
  const store = fakeStore()
  const s = saved()
  expect(saveCurrent(store, s)).toBe(true)
  expect(loadCurrent(store)).toEqual(s)
  expect(nextEncounter(loadCurrent(store)!.session)).toEqual(nextEncounter(s.session))
})

test('finishing moves the session to the finished list once', () => {
  const store = fakeStore()
  saveCurrent(store, saved())
  finishSession(store, saved())
  finishSession(store, saved())
  finishSession(store, saved('b'))
  expect(loadCurrent(store)).toBeNull()
  expect(loadFinished(store).map((s) => s.id)).toEqual(['a', 'b'])
})

test.each(['', '{', 'null', '7', '{}', '{"id":"x"}', '{"id":"x","session":{"records":[]}}', '[null]'])(
  'damaged data is ignored: %s', (text) => {
    const store = fakeStore()
    store.data.set('driftborn.current', text)
    store.data.set('driftborn.finished', text)
    expect(loadCurrent(store)).toBeNull()
    expect(loadFinished(store)).toEqual([])
  })

test('a browser that refuses to save is reported, not thrown', () => {
  const store = fakeStore(true)
  expect(saveCurrent(store, saved())).toBe(false)
  expect(finishSession(store, saved())).toBe(false)
})

test('exported sessions import into another browser, once', () => {
  const store = fakeStore()
  finishSession(store, botSession(1))
  const file = toFile([botSession(1), botSession(2), botSession(3)])
  expect(importFile(store, file)).toEqual({ added: 2, known: 1, rejected: 0, saved: true })
  expect(importFile(store, file)).toEqual({ added: 0, known: 3, rejected: 0, saved: true })
  expect(loadFinished(store)).toEqual([botSession(1), botSession(2), botSession(3)])
})

test('a relic survives export and import', () => {
  const store = fakeStore()
  const s = botSession(1)
  s.relic = createRelic(s.session, 7)
  importFile(store, toFile([s]))
  expect(loadFinished(store)).toEqual([s])
})

test('files that are not exports are refused', () => {
  for (const text of ['', 'hello', '[]', 'null', '{}', '{"app":"other","sessions":[]}', '{"app":"driftborn"}']) {
    expect(importFile(fakeStore(), text)).toBeNull()
  }
})

test('damaged and unfinished sessions in a file are left out', () => {
  type Edit = (s: any) => void
  const edits: Edit[] = [
    (s) => { s.session.records.length = 5 },
    (s) => { s.session.records[0].score = 7 },
    (s) => { s.session.records[0].source = 'me' },
    (s) => { s.session.records[0].encounterId = '<img src=x>' },
    (s) => { s.session.records[0].top = '<b>' },
    (s) => { s.session.records[0].belief = [1] },
    (s) => { s.session.records[0].outcome.activeSeconds = 'soon' },
    (s) => { s.session.records[3].index = 0 },
    (s) => { s.session.character = 'wizard' },
    (s) => { s.session.learner.A = [] },
    (s) => { s.startedAt = 'whenever' },
    (s) => { delete s.panelSeen },
    (s) => { s.relic = { name: '<img src=x>' } },
  ]
  const broken = edits.map((edit, i) => {
    const s = structuredClone(botSession(10 + i))
    edit(s)
    return s
  })
  const store = fakeStore()
  expect(importFile(store, toFile([...broken, botSession(1)]))).toEqual({ added: 1, known: 0, rejected: edits.length, saved: true })
  expect(loadFinished(store).every(isSaved)).toBe(true)
})

test('importing into full storage says so', () => {
  expect(importFile(fakeStore(true), toFile([botSession(1)]))).toMatchObject({ saved: false })
})
