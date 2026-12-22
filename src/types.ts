import type React from 'react'

import type { TutorialSettings } from './config'
import type { TutorialEvent } from './integrations'
import type { Scene, TutorialSession } from './sessionState'
import type { SpotlightTarget } from './spotlight'

export type StepCompletion =
  /** Only the Next button moves on */
  | { type: 'manual' }
  /** Done once this returns true. Read inside a MobX reaction. */
  | { type: 'state'; isComplete: (session: TutorialSession) => boolean }
  /**
   * Done when an event matching this happens. Events come from integrations
   * with other plugins, such as Apollo's changes (see `apolloChange` in the
   * `/apollo` export).
   */
  | { type: 'event'; matches: (event: TutorialEvent) => boolean }
  /**
   * Done once this returns true. Checked every PAGE_CHECK_INTERVAL_MS, for
   * what shows only on the page and not in the session, such as whether a
   * collapsible section is open.
   */
  | { type: 'page'; isComplete: () => boolean }

export interface StepBodyProps {
  settings: TutorialSettings
  /** Show the tutorial's `scene`. Does nothing if it has none. */
  setUpScene: () => void
  close: () => void
}

export interface TutorialStep {
  id: string
  title: string
  Body: React.FC<StepBodyProps>
  completion: StepCompletion
  /** Label for the Next button, defaults to "Next" or "Skip" */
  nextLabel?: string
  /**
   * What to highlight while the step is open. The rest of the page is dimmed,
   * but stays clickable.
   */
  spotlight?: (settings: TutorialSettings) => SpotlightTarget | undefined
}

export interface Tutorial {
  /**
   * Unique and stable: it is used in the `tutorials` config option and to
   * remember which tutorials the user has finished
   */
  id: string
  /** Shown in the tutorial list and the card header */
  title: string
  /** One or two sentences shown in the tutorial list */
  description: string
  /**
   * What a step's "Set up the view for me" button (which calls the step's
   * `setUpScene` prop) shows
   */
  scene?: Scene
  steps: TutorialStep[]
}
