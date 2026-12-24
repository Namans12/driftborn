import { expect, test } from 'vitest'
import { finishSession, loadCurrent, loadFinished, saveCurrent, type SavedSession } from '../src/play/save.ts'
import { nextEncounter, startSession } from '../src/rl/session.ts'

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
