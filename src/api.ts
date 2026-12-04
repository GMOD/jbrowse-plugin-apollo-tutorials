/**
 * The public API for writing tutorials. A tutorial plugin imports from
 * `@apollo-annotation/jbrowse-plugin-apollo-tutorial`, which resolves here, and
 * calls `registerTutorials` in its `install()`.
 */

export type { ChangeEvent, ChangeKind, CreatedFeature } from './changeEvents'
export type { TutorialSettings } from './config'
export { Label, Paragraph, apolloTrackMenu, isChange } from './helpers'
export {
  TUTORIALS_EXTENSION_POINT,
  type TutorialContext,
  type TutorialProvider,
  registerTutorials,
} from './registry'
export {
  APOLLO_SIX_FRAME_DISPLAY_TYPE,
  APOLLO_TRACK_TYPE,
  type Scene,
  type TutorialSession,
  apolloTrackId,
  isApolloTrackShown,
  isAssemblyOpen,
  isFeatureDetailsOpen,
  isLocationShown,
  isPopupOpen,
  isSectionExpanded,
  isSixFrameDisplayShown,
  isStartCodonsShown,
  isTrackSelectorOpen,
  isTrackShown,
  isViewReversed,
} from './sessionState'
export {
  type GenomeLocation,
  type SpotlightTarget,
  parseLocation,
} from './spotlight'
export type {
  StepBodyProps,
  StepCompletion,
  Tutorial,
  TutorialStep,
} from './types'
