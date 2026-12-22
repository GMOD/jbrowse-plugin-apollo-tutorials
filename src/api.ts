/**
 * The public API for writing tutorials. A tutorial plugin imports from
 * `jbrowse-plugin-tutorials`, which resolves here, and calls
 * `registerTutorials` in its `install()`. Helpers for Apollo tutorials are in
 * `jbrowse-plugin-tutorials/apollo`.
 */

export type { TutorialSettings } from './config'
export { Label, Paragraph } from './helpers'
export type { TutorialEvent } from './integrations'
export {
  TUTORIALS_EXTENSION_POINT,
  type TutorialContext,
  type TutorialProvider,
  registerTutorials,
} from './registry'
export {
  type Scene,
  type TutorialSession,
  isAssemblyOpen,
  isLocationShown,
  isPopupOpen,
  isSectionExpanded,
  isTrackSelectorOpen,
  isTrackShown,
  isViewReversed,
  isWidgetOpen,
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
