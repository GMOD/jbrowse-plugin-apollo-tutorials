import { afterEach, describe, expect, it, jest } from '@jest/globals'

import {
  getCompletedTutorials,
  getCreatedRecords,
  getStartedTutorials,
  isDismissed,
  setCompletedTutorials,
  setCreatedRecords,
  setDismissed,
  setStartedTutorials,
} from './storage'

function fakeStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => {
      data.clear()
    },
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key)
    },
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

describe('storage', () => {
  afterEach(() => {
    // @ts-expect-error cleaning up the test global
    delete globalThis.localStorage
  })

  it('remembers and clears the dismissed flag', () => {
    globalThis.localStorage = fakeStorage()
    expect(isDismissed('key')).toBe(false)
    setDismissed('key', true)
    expect(isDismissed('key')).toBe(true)
    setDismissed('key', false)
    expect(isDismissed('key')).toBe(false)
  })

  it('treats unavailable storage as not dismissed', () => {
    const throwing = fakeStorage()
    throwing.getItem = jest.fn(() => {
      throw new Error('blocked')
    })
    throwing.setItem = jest.fn(() => {
      throw new Error('blocked')
    })
    globalThis.localStorage = throwing
    expect(() => {
      setDismissed('key', true)
    }).not.toThrow()
    expect(isDismissed('key')).toBe(false)
  })
})

describe('completed tutorials', () => {
  afterEach(() => {
    // @ts-expect-error cleaning up the test global
    delete globalThis.localStorage
  })

  it('round-trips and ignores bad data', () => {
    globalThis.localStorage = fakeStorage()
    expect(getCompletedTutorials('done')).toEqual([])
    setCompletedTutorials('done', ['a', 'b'])
    expect(getCompletedTutorials('done')).toEqual(['a', 'b'])
    globalThis.localStorage.setItem('done', 'not json')
    expect(getCompletedTutorials('done')).toEqual([])
    globalThis.localStorage.setItem('done', '{"a": 1}')
    expect(getCompletedTutorials('done')).toEqual([])
  })
})

describe('started tutorials and created features', () => {
  afterEach(() => {
    // @ts-expect-error cleaning up the test global
    delete globalThis.localStorage
  })

  it('round-trips started tutorials', () => {
    globalThis.localStorage = fakeStorage()
    expect(getStartedTutorials('started')).toEqual([])
    setStartedTutorials('started', ['a'])
    expect(getStartedTutorials('started')).toEqual(['a'])
  })

  it('round-trips created records and drops malformed entries', () => {
    globalThis.localStorage = fakeStorage()
    expect(getCreatedRecords('created')).toEqual({})
    const gene = { assembly: 'asm', refSeq: 'chr1', featureId: 'g1' }
    setCreatedRecords('created', { a: { apollo: [gene] } })
    expect(getCreatedRecords('created')).toEqual({ a: { apollo: [gene] } })
    globalThis.localStorage.setItem(
      'created',
      JSON.stringify({
        a: { apollo: [gene], other: 'nope', empty: [] },
        b: 'nope',
        c: [gene],
      }),
    )
    expect(getCreatedRecords('created')).toEqual({ a: { apollo: [gene] } })
    globalThis.localStorage.setItem('created', '[1, 2]')
    expect(getCreatedRecords('created')).toEqual({})
  })
})
