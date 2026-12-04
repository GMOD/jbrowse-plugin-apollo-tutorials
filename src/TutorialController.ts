import {
  type IReactionDisposer,
  action,
  makeObservable,
  observable,
  reaction,
} from 'mobx'

import {
  type ChangeEvent,
  type ChangeHistorySnapshot,
  type ChangeLike,
  type CreatedFeature,
  classifyChange,
  snapshotHistory,
} from './changeEvents'
import type { TutorialSettings } from './config'
import type { Scene, TutorialSession } from './sessionState'
import {
  getCompletedTutorials,
  getCreatedFeatures,
  getStartedTutorials,
  isDismissed,
  setCompletedTutorials,
  setCreatedFeatures,
  setDismissed,
  setStartedTutorials,
} from './storage'
import type { Tutorial, TutorialStep } from './types'

/** How long the "done" state shows before moving to the next step */
export const ADVANCE_DELAY_MS = 1500
/** How often a step with a "page" completion checks the page */
export const PAGE_CHECK_INTERVAL_MS = 250

/**
 * What the controller needs from the session. Kept small so the controller can
 * be tested without a JBrowse session.
 */
export interface TutorialEnvironment {
  /** Observable count of applied Apollo changes */
  getChangeCount(): number
  getChangeStacks(): {
    recentChanges: readonly ChangeLike[]
    undoneChanges: readonly ChangeLike[]
  }
  /** Runs a step's state check. Called inside a MobX reaction. */
  checkState(isComplete: (session: TutorialSession) => boolean): boolean
  /** Show this scene */
  setUpScene(scene: Scene): Promise<void>
  /**
   * Delete top-level features a tutorial created, wherever they still exist.
   * Only annotations saved in the browser are touched, never ones on a
   * collaboration server.
   */
  deleteFeatures(features: readonly CreatedFeature[]): Promise<void>
  /**
   * Replace the session with a fresh one and open this tutorial at its first
   * step there. This controller is disposed along with the old session.
   */
  startInFreshSession(tutorialId: string): void
  notifyError(message: string): void
}

export class TutorialController {
  open = false
  minimized = false
  /** The running tutorial, or undefined while the tutorial list is shown */
  tutorialId: string | undefined = undefined
  stepIndex = 0
  /** The current step was completed and will advance shortly */
  stepComplete = false
  dontShowAgain: boolean
  /** Whether to dim the page around the current step's target */
  spotlightEnabled = true
  /** IDs of the tutorials the user has finished */
  completedTutorialIds: string[]
  /** A restart is deleting the tutorial's annotations */
  restarting = false
  /** IDs of the tutorials the user has started at least once */
  private startedTutorialIds: string[]
  /** Top-level features each tutorial created, by tutorial ID */
  private createdFeatures: Record<string, CreatedFeature[]>

  private disposers: IReactionDisposer[] = []
  private stepDisposer: IReactionDisposer | undefined
  private advanceTimer: ReturnType<typeof setTimeout> | undefined
  private pageCheckTimer: ReturnType<typeof setInterval> | undefined
  private history: ChangeHistorySnapshot

  constructor(
    public readonly tutorials: Tutorial[],
    public readonly settings: TutorialSettings,
    private readonly env: TutorialEnvironment,
  ) {
    this.dontShowAgain = isDismissed(settings.storageKey)
    this.completedTutorialIds = getCompletedTutorials(this.completedStorageKey)
    this.startedTutorialIds = getStartedTutorials(this.startedStorageKey)
    this.createdFeatures = getCreatedFeatures(this.createdStorageKey)
    const { recentChanges, undoneChanges } = env.getChangeStacks()
    this.history = snapshotHistory(recentChanges, undoneChanges)
    makeObservable<
      TutorialController,
      'markStepComplete' | 'setRestarting' | 'startedTutorialIds'
    >(this, {
      open: observable,
      minimized: observable,
      tutorialId: observable,
      stepIndex: observable,
      completedTutorialIds: observable,
      restarting: observable,
      startedTutorialIds: observable,
      stepComplete: observable,
      dontShowAgain: observable,
      spotlightEnabled: observable,
      setSpotlightEnabled: action,
      show: action,
      start: action,
      showList: action,
      close: action,
      finish: action,
      goTo: action,
      next: action,
      back: action,
      setMinimized: action,
      setDontShowAgain: action,
      markStepComplete: action,
      restart: action,
      setRestarting: action,
    })
    this.disposers.push(
      reaction(
        () => env.getChangeCount(),
        () => {
          this.handleChange()
        },
      ),
    )
  }

  /** The running tutorial, or undefined while the tutorial list is shown */
  get tutorial(): Tutorial | undefined {
    return this.tutorials.find((tutorial) => tutorial.id === this.tutorialId)
  }

  /** Whether there is a choice of tutorials, so the list is worth showing */
  get hasTutorialList() {
    return this.tutorials.length > 1
  }

  get steps(): TutorialStep[] {
    return this.tutorial?.steps ?? []
  }

  get currentStep(): TutorialStep | undefined {
    return this.steps[this.stepIndex]
  }

  get isLastStep() {
    return this.stepIndex === this.steps.length - 1
  }

  isCompleted(tutorialId: string) {
    return this.completedTutorialIds.includes(tutorialId)
  }

  /** Show the tutorial if the user hasn't asked not to see it */
  autoStart() {
    if (this.settings.enabled && !this.dontShowAgain) {
      this.show()
    }
  }

  /**
   * Open the tutorial list, or go straight into the tutorial if there is only
   * one
   */
  show() {
    const [onlyTutorial] = this.tutorials
    if (this.hasTutorialList || !onlyTutorial) {
      this.showList()
    } else {
      this.start(onlyTutorial.id)
    }
  }

  /**
   * Open a tutorial at its first step. A tutorial the user has started before
   * is restarted instead, so it begins from scratch, unless `fresh` says this
   * is already a fresh start.
   */
  start(tutorialId: string, { fresh = false }: { fresh?: boolean } = {}) {
    if (!this.tutorials.some((tutorial) => tutorial.id === tutorialId)) {
      throw new Error(`No tutorial with ID "${tutorialId}"`)
    }
    if (!fresh && this.startedTutorialIds.includes(tutorialId)) {
      this.restart(tutorialId)
      return
    }
    if (!this.startedTutorialIds.includes(tutorialId)) {
      this.startedTutorialIds = [...this.startedTutorialIds, tutorialId]
      setStartedTutorials(this.startedStorageKey, this.startedTutorialIds)
    }
    this.open = true
    this.minimized = false
    this.tutorialId = tutorialId
    this.goTo(0)
  }

  /**
   * Start a tutorial over: delete the annotations it created, then open it at
   * its first step in a fresh session
   */
  restart(tutorialId: string) {
    if (this.restarting) {
      return
    }
    this.clearStepWatchers()
    this.open = true
    this.minimized = false
    this.tutorialId = tutorialId
    this.stepIndex = 0
    this.stepComplete = false
    this.setRestarting(true)
    const features = this.createdFeatures[tutorialId] ?? []
    this.env
      .deleteFeatures(features)
      .then(
        () => {
          this.forgetCreatedFeatures(tutorialId)
        },
        (error: unknown) => {
          console.error(error)
          this.env.notifyError(
            `Could not delete the annotations from the last time you ran this tutorial: ${String(error)}`,
          )
        },
      )
      .finally(() => {
        this.setRestarting(false)
        this.env.startInFreshSession(tutorialId)
      })
  }

  /** Whether starting this tutorial would start it over */
  hasStarted(tutorialId: string) {
    return this.startedTutorialIds.includes(tutorialId)
  }

  showList() {
    this.clearStepWatchers()
    this.open = true
    this.minimized = false
    this.tutorialId = undefined
    this.stepIndex = 0
    this.stepComplete = false
  }

  close() {
    this.open = false
    this.clearStepWatchers()
  }

  /**
   * Record the running tutorial as finished and stop opening automatically.
   * Goes back to the tutorial list if there are others to choose from.
   */
  finish() {
    const { tutorialId } = this
    if (tutorialId && !this.isCompleted(tutorialId)) {
      this.completedTutorialIds = [...this.completedTutorialIds, tutorialId]
      setCompletedTutorials(this.completedStorageKey, this.completedTutorialIds)
    }
    this.setDontShowAgain(true)
    if (this.hasTutorialList) {
      this.showList()
    } else {
      this.close()
    }
  }

  goTo(index: number) {
    if (!this.tutorial) {
      return
    }
    this.clearStepWatchers()
    this.stepIndex = Math.max(0, Math.min(index, this.steps.length - 1))
    this.stepComplete = false
    this.watchStep()
  }

  next() {
    if (this.isLastStep) {
      this.finish()
      return
    }
    this.goTo(this.stepIndex + 1)
  }

  back() {
    this.goTo(this.stepIndex - 1)
  }

  setMinimized(minimized: boolean) {
    this.minimized = minimized
  }

  setSpotlightEnabled(spotlightEnabled: boolean) {
    this.spotlightEnabled = spotlightEnabled
  }

  setDontShowAgain(dontShowAgain: boolean) {
    this.dontShowAgain = dontShowAgain
    setDismissed(this.settings.storageKey, dontShowAgain)
  }

  /** Show the running tutorial's `scene`. Does nothing if it has none. */
  setUpScene() {
    const scene = this.tutorial?.scene
    if (!scene) {
      console.warn(
        `Apollo tutorial: "${this.tutorialId}" has no scene to set up the view with`,
      )
      return
    }
    this.env.setUpScene(scene).catch((error: unknown) => {
      console.error(error)
      this.env.notifyError(
        `Could not set up the tutorial view: ${String(error)}`,
      )
    })
  }

  dispose() {
    this.clearStepWatchers()
    for (const disposer of this.disposers) {
      disposer()
    }
    this.disposers = []
  }

  private get completedStorageKey() {
    return `${this.settings.storageKey}Completed`
  }

  private get startedStorageKey() {
    return `${this.settings.storageKey}Started`
  }

  private get createdStorageKey() {
    return `${this.settings.storageKey}Created`
  }

  private setRestarting(restarting: boolean) {
    this.restarting = restarting
  }

  private rememberCreatedFeatures(features: readonly CreatedFeature[]) {
    const { tutorialId } = this
    if (!tutorialId || features.length === 0) {
      return
    }
    const known = this.createdFeatures[tutorialId] ?? []
    const added = features.filter(
      (feature) =>
        !known.some(
          (k) =>
            k.assembly === feature.assembly &&
            k.featureId === feature.featureId,
        ),
    )
    if (added.length === 0) {
      return
    }
    this.createdFeatures = {
      ...this.createdFeatures,
      [tutorialId]: [...known, ...added],
    }
    setCreatedFeatures(this.createdStorageKey, this.createdFeatures)
  }

  private forgetCreatedFeatures(tutorialId: string) {
    const { [tutorialId]: _forgotten, ...rest } = this.createdFeatures
    this.createdFeatures = rest
    setCreatedFeatures(this.createdStorageKey, rest)
  }

  private watchStep() {
    const step = this.currentStep
    if (!this.open || !step) {
      return
    }
    const { completion } = step
    if (completion.type === 'page') {
      const check = () => {
        if (completion.isComplete()) {
          this.markStepComplete()
        }
      }
      this.pageCheckTimer = setInterval(check, PAGE_CHECK_INTERVAL_MS)
      check()
      return
    }
    if (completion.type !== 'state') {
      return
    }
    this.stepDisposer = reaction(
      () => this.env.checkState(completion.isComplete),
      (complete) => {
        if (complete) {
          this.markStepComplete()
        }
      },
      { fireImmediately: true },
    )
  }

  private clearStepWatchers() {
    this.stepDisposer?.()
    this.stepDisposer = undefined
    this.stopPageCheck()
    if (this.advanceTimer !== undefined) {
      clearTimeout(this.advanceTimer)
      this.advanceTimer = undefined
    }
  }

  private handleChange() {
    const { recentChanges, undoneChanges } = this.env.getChangeStacks()
    const event = classifyChange(this.history, recentChanges, undoneChanges)
    this.history = snapshotHistory(recentChanges, undoneChanges)
    if (event) {
      this.handleChangeEvent(event)
    }
  }

  private handleChangeEvent(event: ChangeEvent) {
    // Remember what a running tutorial creates, so restarting it can delete it
    if (this.open && this.tutorialId && !this.restarting) {
      this.rememberCreatedFeatures(event.createdFeatures)
    }
    const step = this.currentStep
    if (!this.open || this.stepComplete || !step) {
      return
    }
    const { completion } = step
    if (completion.type === 'change' && completion.matches(event)) {
      this.markStepComplete()
    }
  }

  private stopPageCheck() {
    if (this.pageCheckTimer !== undefined) {
      clearInterval(this.pageCheckTimer)
      this.pageCheckTimer = undefined
    }
  }

  private markStepComplete() {
    if (this.stepComplete) {
      return
    }
    this.stepComplete = true
    this.stepDisposer?.()
    this.stepDisposer = undefined
    this.stopPageCheck()
    this.advanceTimer = setTimeout(() => {
      this.advanceTimer = undefined
      this.next()
    }, ADVANCE_DELAY_MS)
  }
}
