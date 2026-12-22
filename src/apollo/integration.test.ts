import { describe, expect, it, jest } from '@jest/globals'
import { action, observable, observableRef } from 'mobx'

import type { TutorialEvent } from '../integrations'
import type { TutorialSession } from '../sessionState'

import type { ChangeLike } from './changeEvents'
import { apolloChange, apolloScene, isApolloChange } from './helpers'
import { type ApolloChangeEvent, createApolloIntegration } from './integration'

function makeDataStore() {
  const store = observable(
    {
      changeCount: 0,
      changeManager: {
        recentChanges: [] as ChangeLike[],
        undoneChanges: [] as ChangeLike[],
      },
      deleteFeature: jest.fn(),
      getFeature: jest.fn<() => unknown>(),
      incrementChangeCount() {
        store.changeCount++
      },
    },
    { deleteFeature: false, getFeature: false },
  )
  return {
    store,
    submit: action((change: ChangeLike) => {
      store.changeManager.recentChanges.push(change)
      store.changeManager.undoneChanges.length = 0
      store.changeCount++
    }),
    undo: action(() => {
      const change = store.changeManager.recentChanges.pop()
      if (change) {
        store.changeManager.undoneChanges.push(change)
      }
      store.changeCount++
    }),
    redo: action(() => {
      const change = store.changeManager.undoneChanges.pop()
      if (change) {
        store.changeManager.recentChanges.push(change)
      }
      store.changeCount++
    }),
  }
}

/** A session that Apollo may add its data store to later */
function makeSession() {
  const fields: { apolloDataStore?: unknown } = {}
  const session = observable(fields, { apolloDataStore: observableRef })
  return {
    session: session as unknown as TutorialSession,
    loadApollo: action((store: unknown) => {
      session.apolloDataStore = store
    }),
  }
}

const addGene: ChangeLike = {
  typeName: 'AddFeatureChange',
  assembly: 'asm',
  changes: [{ addedFeature: { _id: 'gene1', refSeq: 'chr1' } }],
}

describe('Apollo integration', () => {
  it('does nothing without Apollo, then starts once Apollo loads', () => {
    const { session, loadApollo } = makeSession()
    const onAvailable = jest.fn()
    const integration = createApolloIntegration({ onAvailable })
    const emit = jest.fn()
    const detach = integration.attach(session, emit)
    expect(onAvailable).not.toHaveBeenCalled()

    const { store, submit, undo, redo } = makeDataStore()
    // A change made before Apollo is found isn't reported
    store.changeManager.recentChanges.push({ typeName: 'Old' })
    loadApollo(store)
    expect(onAvailable).toHaveBeenCalledTimes(1)
    expect(emit).not.toHaveBeenCalled()

    submit(addGene)
    expect(emit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        source: 'apollo',
        kind: 'change',
        typeName: 'AddFeatureChange',
      }),
      [{ assembly: 'asm', refSeq: 'chr1', featureId: 'gene1' }],
    )
    undo()
    expect(emit).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'undo' }),
      [],
    )
    redo()
    expect(emit).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'redo' }),
      expect.anything(),
    )

    detach()
    submit({ typeName: 'LocationEndChange' })
    expect(emit).toHaveBeenCalledTimes(3)
  })

  it('stops waiting for Apollo when detached', () => {
    const { session, loadApollo } = makeSession()
    const onAvailable = jest.fn()
    const detach = createApolloIntegration({ onAvailable }).attach(
      session,
      jest.fn(),
    )
    detach()
    loadApollo(makeDataStore().store)
    expect(onAvailable).not.toHaveBeenCalled()
  })

  it('ignores malformed records when cleaning up', async () => {
    const { session, loadApollo } = makeSession()
    const { store } = makeDataStore()
    loadApollo(store)
    const integration = createApolloIntegration()
    await integration.cleanUp?.(session, [{ featureId: 'x' }, 'nope'])
    expect(store.changeCount).toBe(0)
    // Valid records for an assembly that isn't saved in the browser are
    // skipped, but Apollo is told to redraw
    await integration.cleanUp?.(session, [
      { assembly: 'asm', refSeq: 'chr1', featureId: 'gene1' },
    ])
    expect(store.deleteFeature).not.toHaveBeenCalled()
    expect(store.changeCount).toBe(1)
  })

  it('fails to clean up if Apollo never loads', async () => {
    jest.useFakeTimers()
    const { session } = makeSession()
    const cleanUp = createApolloIntegration().cleanUp?.(session, [
      { assembly: 'asm', refSeq: 'chr1', featureId: 'gene1' },
    ])
    const rejected = expect(cleanUp).rejects.toThrow()
    await jest.runAllTimersAsync()
    await rejected
    jest.useRealTimers()
  })
})

describe('Apollo helpers', () => {
  const change: ApolloChangeEvent = {
    source: 'apollo',
    kind: 'change',
    typeName: 'LocationEndChange',
    isChildFeature: false,
    createdFeatures: [],
    newStarts: [],
  }

  it('matches only Apollo changes', () => {
    const other: TutorialEvent = { source: 'other' }
    expect(isApolloChange(change, 'LocationEndChange')).toBe(true)
    expect(isApolloChange(change, 'TypeChange')).toBe(false)
    const undo: ApolloChangeEvent = { ...change, kind: 'undo' }
    expect(isApolloChange(undo, 'LocationEndChange')).toBe(false)
    expect(isApolloChange(other, 'LocationEndChange')).toBe(false)

    const completion = apolloChange((event) => event.kind === 'change')
    expect(completion.type).toBe('event')
    if (completion.type === 'event') {
      expect(completion.matches(change)).toBe(true)
      expect(completion.matches(other)).toBe(false)
    }
  })

  it('builds a scene with the Apollo track first', () => {
    expect(
      apolloScene({
        assemblyName: 'volvox',
        locus: 'ctgA:1..100',
        evidenceTrackIds: ['genes', 'rnaseq'],
        geneTrackHeight: 300,
      }),
    ).toEqual({
      assemblyName: 'volvox',
      locus: 'ctgA:1..100',
      trackIds: ['apollo_track_volvox', 'genes', 'rnaseq'],
      trackHeights: { genes: 300 },
      openTrackSelector: undefined,
    })
  })
})
