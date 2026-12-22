/**
 * Everything the tutorials know about Apollo's internal state is in this file
 * and localAnnotations.ts. They don't import jbrowse-plugin-apollo, so these
 * are duck-typed and every accessor tolerates missing properties, including
 * Apollo not being loaded at all. If Apollo's internals change, update these.
 */
import {
  type DisplayLike,
  type TutorialSession,
  getLinearGenomeViews,
  isObject,
  isWidgetOpen,
} from '../sessionState'

import type { ChangeLike } from './changeEvents'

/** Track type added by jbrowse-plugin-apollo */
export const APOLLO_TRACK_TYPE = 'ApolloTrack'
export const APOLLO_SIX_FRAME_DISPLAY_TYPE = 'LinearApolloSixFrameDisplay'
/** Drawer widgets Apollo opens when a feature is clicked */
export const APOLLO_DETAILS_WIDGET_TYPES: readonly string[] = [
  'ApolloFeatureDetailsWidget',
  'ApolloTranscriptDetails',
]

/** Apollo makes a local track for each assembly with this ID */
export function apolloTrackId(assemblyName: string) {
  return `apollo_track_${assemblyName}`
}

interface ChangeManagerLike {
  recentChanges: ChangeLike[]
  undoneChanges: ChangeLike[]
}

export interface ApolloDataStoreLike {
  /** Observable. Incremented after each change is applied. */
  changeCount: number
  changeManager: ChangeManagerLike
  /** Saves annotations in the browser. Assemblies without a server use it. */
  localDriver?: unknown
  /** The driver that saves this assembly's annotations */
  getBackendDriver?(assemblyName: string): unknown
  getFeature?(featureId: string): unknown
  deleteFeature?(featureId: string): void
  incrementChangeCount?(): void
}

/** What Apollo adds to the session */
interface ApolloSessionFields {
  apolloDataStore?: unknown
  apolloSelectedFeature?: unknown
}

/** Apollo's data store, or undefined if Apollo isn't loaded (yet) */
export function getApolloDataStore(
  session: TutorialSession,
): ApolloDataStoreLike | undefined {
  const { apolloDataStore } = session as TutorialSession & ApolloSessionFields
  if (
    isObject(apolloDataStore) &&
    typeof apolloDataStore.changeCount === 'number' &&
    isObject(apolloDataStore.changeManager)
  ) {
    return apolloDataStore as unknown as ApolloDataStoreLike
  }
  return undefined
}

export function getChangeStacks(session: TutorialSession) {
  const changeManager = getApolloDataStore(session)?.changeManager
  return {
    recentChanges: Array.isArray(changeManager?.recentChanges)
      ? changeManager.recentChanges
      : [],
    undoneChanges: Array.isArray(changeManager?.undoneChanges)
      ? changeManager.undoneChanges
      : [],
  }
}

type ApolloDisplayLike = DisplayLike & {
  /** Set on the six-frame display by "Show start codons" */
  showStartCodons?: boolean
}

function getApolloTracks(session: TutorialSession) {
  return getLinearGenomeViews(session).flatMap((view) =>
    view.tracks.filter((track) => track.type === APOLLO_TRACK_TYPE),
  )
}

export function isApolloTrackShown(session: TutorialSession) {
  return getApolloTracks(session).length > 0
}

export function isSixFrameDisplayShown(session: TutorialSession) {
  return getApolloTracks(session).some((track) =>
    track.displays.some(
      (display) => display.type === APOLLO_SIX_FRAME_DISPLAY_TYPE,
    ),
  )
}

/** Whether a six-frame display of an Apollo track shows start codons */
export function isStartCodonsShown(session: TutorialSession) {
  return getApolloTracks(session).some((track) =>
    track.displays.some(
      (display: ApolloDisplayLike) =>
        display.type === APOLLO_SIX_FRAME_DISPLAY_TYPE &&
        display.showStartCodons === true,
    ),
  )
}

export function isFeatureDetailsOpen(session: TutorialSession) {
  const { apolloSelectedFeature } = session as TutorialSession &
    ApolloSessionFields
  return (
    Boolean(apolloSelectedFeature) &&
    APOLLO_DETAILS_WIDGET_TYPES.some((type) => isWidgetOpen(session, type))
  )
}
