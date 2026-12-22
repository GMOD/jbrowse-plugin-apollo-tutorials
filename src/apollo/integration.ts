import { reaction, when } from 'mobx'

import type { TutorialEvent, TutorialIntegration } from '../integrations'
import type { TutorialSession } from '../sessionState'

import {
  type ChangeEvent,
  type ChangeHistorySnapshot,
  classifyChange,
  isCreatedFeature,
  snapshotHistory,
} from './changeEvents'
import { deleteLocalFeatures } from './localAnnotations'
import { getApolloDataStore, getChangeStacks } from './sessionState'

export const APOLLO_EVENT_SOURCE = 'apollo'

/** An Apollo change, undo or redo, as a step's `event` completion sees it */
export interface ApolloChangeEvent extends ChangeEvent, TutorialEvent {
  source: typeof APOLLO_EVENT_SOURCE
}

export function isApolloEvent(
  event: TutorialEvent,
): event is ApolloChangeEvent {
  return event.source === APOLLO_EVENT_SOURCE
}

/**
 * How long starting a tutorial over waits for Apollo to load before giving up
 * on deleting the annotations the tutorial made
 */
const CLEAN_UP_TIMEOUT_MS = 10_000

/**
 * Sends an event for each Apollo change, undo and redo, and deletes the
 * top-level features a tutorial created when it is started over. Does nothing
 * until Apollo's data store appears on the session, so it is harmless in a
 * JBrowse without Apollo.
 */
export function createApolloIntegration({
  onAvailable,
}: {
  /** Called the first time Apollo is found in a session */
  onAvailable?: () => void
} = {}): TutorialIntegration {
  return {
    source: APOLLO_EVENT_SOURCE,

    attach(session, emit) {
      let disposeChanges: (() => void) | undefined
      const disposeWhen = when(
        () => getApolloDataStore(session) !== undefined,
        () => {
          onAvailable?.()
          const stacks = getChangeStacks(session)
          let history: ChangeHistorySnapshot = snapshotHistory(
            stacks.recentChanges,
            stacks.undoneChanges,
          )
          disposeChanges = reaction(
            () => getApolloDataStore(session)?.changeCount ?? 0,
            () => {
              const { recentChanges, undoneChanges } = getChangeStacks(session)
              const change = classifyChange(
                history,
                recentChanges,
                undoneChanges,
              )
              history = snapshotHistory(recentChanges, undoneChanges)
              if (change) {
                const event: ApolloChangeEvent = {
                  ...change,
                  source: APOLLO_EVENT_SOURCE,
                }
                emit(event, change.createdFeatures)
              }
            },
          )
        },
      )
      return () => {
        disposeWhen()
        disposeChanges?.()
      }
    },

    async cleanUp(session: TutorialSession, created: unknown[]) {
      const features = created.filter((record) => isCreatedFeature(record))
      if (features.length === 0) {
        return
      }
      // Starting over right after the page loads can come before Apollo is
      // ready. Throwing keeps the records, so the next start over tries again.
      await when(() => getApolloDataStore(session) !== undefined, {
        timeout: CLEAN_UP_TIMEOUT_MS,
      })
      await deleteLocalFeatures(session, features)
    },
  }
}
