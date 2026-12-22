/**
 * Helpers for writing tutorials for Apollo. Import them from
 * `jbrowse-plugin-tutorials/apollo`. They don't import jbrowse-plugin-apollo,
 * and the tutorial plugin works without Apollo.
 */

export type { ChangeKind, CreatedFeature } from './changeEvents'
export {
  apolloChange,
  apolloMenu,
  apolloScene,
  apolloTrackMenu,
  isApolloChange,
} from './helpers'
export {
  APOLLO_EVENT_SOURCE,
  type ApolloChangeEvent,
  isApolloEvent,
} from './integration'
export {
  APOLLO_SIX_FRAME_DISPLAY_TYPE,
  APOLLO_TRACK_TYPE,
  apolloTrackId,
  isApolloTrackShown,
  isFeatureDetailsOpen,
  isSixFrameDisplayShown,
  isStartCodonsShown,
} from './sessionState'
