import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { action, observable } from 'mobx'

import {
  ADVANCE_DELAY_MS,
  PAGE_CHECK_INTERVAL_MS,
  TutorialController,
  type TutorialEnvironment,
} from './TutorialController'
import type { ChangeLike } from './changeEvents'
import type { TutorialSettings } from './config'
import type { Tutorial, TutorialStep } from './types'

const settings: TutorialSettings = {
  enabled: true,
  tutorials: [],
  userGuideUrl: '',
  skipAutoStartUrlParams: [],
  storageKey: 'test-tutorial',
}

const Body = () => null

const steps: TutorialStep[] = [
  { id: 'welcome', title: 'Welcome', Body, completion: { type: 'manual' } },
  {
    id: 'track',
    title: 'Track',
    Body,
    completion: {
      type: 'state',
      isComplete: (session) =>
        (session as unknown as { trackShown: boolean }).trackShown,
    },
  },
  {
    id: 'drag',
    title: 'Drag',
    Body,
    completion: {
      type: 'change',
      matches: (event) =>
        event.kind === 'change' && event.typeName === 'LocationEndChange',
    },
  },
  {
    id: 'undo',
    title: 'Undo',
    Body,
    completion: { type: 'change', matches: (event) => event.kind === 'undo' },
  },
  { id: 'done', title: 'Done', Body, completion: { type: 'manual' } },
]

const tutorial: Tutorial = {
  id: 'main',
  title: 'Main',
  description: 'The main tutorial.',
  steps,
}

const other: Tutorial = {
  id: 'other',
  title: 'Other',
  description: 'Another tutorial.',
  steps: [{ id: 'only', title: 'Only', Body, completion: { type: 'manual' } }],
}

function makeEnvironment() {
  const state = observable({ changeCount: 0, trackShown: false })
  const recentChanges: ChangeLike[] = []
  const undoneChanges: ChangeLike[] = []
  const deleteFeatures = jest.fn<TutorialEnvironment['deleteFeatures']>(() =>
    Promise.resolve(),
  )
  const startInFreshSession =
    jest.fn<TutorialEnvironment['startInFreshSession']>()
  const notifyError = jest.fn<TutorialEnvironment['notifyError']>()
  const env: TutorialEnvironment = {
    getChangeCount: () => state.changeCount,
    getChangeStacks: () => ({ recentChanges, undoneChanges }),
    checkState: (isComplete) => isComplete(state as never),
    setUpScene: () => Promise.resolve(),
    deleteFeatures,
    startInFreshSession,
    notifyError,
  }
  return {
    env,
    deleteFeatures,
    startInFreshSession,
    notifyError,
    showTrack: action(() => {
      state.trackShown = true
    }),
    submit: action((change: ChangeLike) => {
      recentChanges.push(change)
      undoneChanges.length = 0
      state.changeCount++
    }),
    undo: action(() => {
      const change = recentChanges.pop()
      if (change) {
        undoneChanges.push(change)
      }
      state.changeCount++
    }),
  }
}

describe('TutorialController', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    const data = new Map<string, string>()
    globalThis.localStorage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value)
      },
      removeItem: (key: string) => {
        data.delete(key)
      },
    } as Storage
  })

  it('opens automatically unless dismissed', () => {
    const { env } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    controller.autoStart()
    expect(controller.open).toBe(true)
    controller.setDontShowAgain(true)
    controller.close()

    const second = new TutorialController([tutorial], settings, env)
    second.autoStart()
    expect(second.open).toBe(false)
    // The menu item can still open it
    second.show()
    expect(second.open).toBe(true)
  })

  it('does not open automatically when disabled in the config', () => {
    const { env } = makeEnvironment()
    const controller = new TutorialController(
      [tutorial],
      { ...settings, enabled: false },
      env,
    )
    controller.autoStart()
    expect(controller.open).toBe(false)
  })

  it('advances when each step is done', () => {
    const { env, showTrack, submit, undo } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    controller.start('main')
    controller.next()
    expect(controller.currentStep?.id).toBe('track')

    showTrack()
    expect(controller.stepComplete).toBe(true)
    jest.advanceTimersByTime(ADVANCE_DELAY_MS)
    expect(controller.currentStep?.id).toBe('drag')

    // A change that doesn't match the step is ignored
    submit({ typeName: 'TypeChange' })
    expect(controller.stepComplete).toBe(false)
    submit({ typeName: 'LocationEndChange' })
    expect(controller.stepComplete).toBe(true)
    jest.advanceTimersByTime(ADVANCE_DELAY_MS)
    expect(controller.currentStep?.id).toBe('undo')

    undo()
    jest.advanceTimersByTime(ADVANCE_DELAY_MS)
    expect(controller.currentStep?.id).toBe('done')
  })

  it('completes a state step right away if it is already true', () => {
    const { env, showTrack } = makeEnvironment()
    showTrack()
    const controller = new TutorialController([tutorial], settings, env)
    controller.start('main')
    controller.next()
    expect(controller.stepComplete).toBe(true)
  })

  it('checks the page for a page step until it is done', () => {
    const { env } = makeEnvironment()
    let sectionOpen = false
    const isComplete = jest.fn(() => sectionOpen)
    const pageTutorial: Tutorial = {
      id: 'page',
      title: 'Page',
      description: 'A tutorial with a page step.',
      steps: [
        {
          id: 'open-section',
          title: 'Open a section',
          Body,
          completion: { type: 'page', isComplete },
        },
        { id: 'done', title: 'Done', Body, completion: { type: 'manual' } },
      ],
    }
    const controller = new TutorialController([pageTutorial], settings, env)
    controller.start('page')
    expect(controller.stepComplete).toBe(false)

    jest.advanceTimersByTime(PAGE_CHECK_INTERVAL_MS)
    expect(controller.stepComplete).toBe(false)

    sectionOpen = true
    jest.advanceTimersByTime(PAGE_CHECK_INTERVAL_MS)
    expect(controller.stepComplete).toBe(true)

    // Once it's done, the page isn't checked any more
    const calls = isComplete.mock.calls.length
    jest.advanceTimersByTime(ADVANCE_DELAY_MS)
    expect(isComplete.mock.calls).toHaveLength(calls)
    expect(controller.currentStep?.id).toBe('done')
  })

  it('stops checking the page when leaving a page step', () => {
    const { env } = makeEnvironment()
    const isComplete = jest.fn(() => false)
    const pageTutorial: Tutorial = {
      id: 'page',
      title: 'Page',
      description: 'A tutorial with a page step.',
      steps: [
        {
          id: 'open-section',
          title: 'Open a section',
          Body,
          completion: { type: 'page', isComplete },
        },
        { id: 'done', title: 'Done', Body, completion: { type: 'manual' } },
      ],
    }
    const controller = new TutorialController([pageTutorial], settings, env)
    controller.start('page')
    controller.next()
    const calls = isComplete.mock.calls.length
    jest.advanceTimersByTime(PAGE_CHECK_INTERVAL_MS * 4)
    expect(isComplete.mock.calls).toHaveLength(calls)
  })

  it('cancels a pending advance when the user navigates', () => {
    const { env, submit } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    controller.start('main')
    controller.goTo(2)
    submit({ typeName: 'LocationEndChange' })
    controller.back()
    jest.advanceTimersByTime(ADVANCE_DELAY_MS)
    expect(controller.currentStep?.id).toBe('track')
  })

  it('remembers dismissal when finished', () => {
    const { env } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    controller.start('main')
    controller.goTo(steps.length - 1)
    controller.next()
    expect(controller.open).toBe(false)
    expect(globalThis.localStorage.getItem('test-tutorial')).toBe('true')
  })

  it('goes straight into the only tutorial', () => {
    const { env } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    controller.show()
    expect(controller.tutorialId).toBe('main')
    expect(controller.currentStep?.id).toBe('welcome')
  })

  it('shows the list when there is a choice of tutorials', () => {
    const { env } = makeEnvironment()
    const controller = new TutorialController([tutorial, other], settings, env)
    controller.autoStart()
    expect(controller.open).toBe(true)
    expect(controller.tutorial).toBeUndefined()
    expect(controller.currentStep).toBeUndefined()

    controller.start('other')
    expect(controller.currentStep?.id).toBe('only')
    expect(controller.isLastStep).toBe(true)

    // Finishing records it and goes back to the list
    controller.next()
    expect(controller.open).toBe(true)
    expect(controller.tutorial).toBeUndefined()
    expect(controller.isCompleted('other')).toBe(true)
    expect(controller.isCompleted('main')).toBe(false)

    const reloaded = new TutorialController([tutorial, other], settings, env)
    expect(reloaded.isCompleted('other')).toBe(true)
  })

  it('stops watching the step when going back to the list', () => {
    const { env, showTrack } = makeEnvironment()
    const controller = new TutorialController([tutorial, other], settings, env)
    controller.start('main')
    controller.goTo(1)
    controller.showList()
    showTrack()
    expect(controller.stepComplete).toBe(false)
  })

  it('rejects unknown tutorial IDs', () => {
    const { env } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    expect(() => {
      controller.start('missing')
    }).toThrow()
  })

  it('ignores changes while closed', () => {
    const { env, submit } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    controller.start('main')
    controller.goTo(2)
    controller.close()
    submit({ typeName: 'LocationEndChange' })
    expect(controller.stepComplete).toBe(false)
  })

  it('restarts a tutorial that was started before', async () => {
    const { env, submit, deleteFeatures, startInFreshSession } =
      makeEnvironment()
    const gene = { assembly: 'asm', refSeq: 'chr1', featureId: 'gene1' }
    const controller = new TutorialController([tutorial, other], settings, env)
    controller.start('main')
    submit({
      typeName: 'AddFeatureChange',
      assembly: 'asm',
      changes: [{ addedFeature: { _id: 'gene1', refSeq: 'chr1' } }],
    })
    // Child features are deleted with their gene, so aren't recorded
    submit({
      typeName: 'AddFeatureChange',
      assembly: 'asm',
      changes: [
        {
          parentFeatureId: 'gene1',
          addedFeature: { _id: 'mrna1', refSeq: 'chr1' },
        },
      ],
    })
    controller.showList()

    // Changes made outside a running tutorial aren't recorded
    submit({
      typeName: 'AddFeatureChange',
      assembly: 'asm',
      changes: [{ addedFeature: { _id: 'mine', refSeq: 'chr1' } }],
    })

    // A reload keeps the record
    const reloaded = new TutorialController([tutorial, other], settings, env)
    expect(reloaded.hasStarted('main')).toBe(true)
    expect(reloaded.hasStarted('other')).toBe(false)
    reloaded.start('main')
    expect(reloaded.restarting).toBe(true)
    expect(deleteFeatures).toHaveBeenCalledWith([gene])
    await jest.runAllTimersAsync()
    expect(reloaded.restarting).toBe(false)
    expect(startInFreshSession).toHaveBeenCalledWith('main')

    // The new session's controller starts it fresh, with nothing left to delete
    const fresh = new TutorialController([tutorial, other], settings, env)
    fresh.start('main', { fresh: true })
    expect(fresh.currentStep?.id).toBe('welcome')
    fresh.restart('main')
    expect(deleteFeatures).toHaveBeenLastCalledWith([])
  })

  it('starts fresh even if deleting fails', async () => {
    const { env, deleteFeatures, notifyError, startInFreshSession } =
      makeEnvironment()
    deleteFeatures.mockImplementation(() =>
      Promise.reject(new Error('blocked')),
    )
    jest.spyOn(console, 'error').mockImplementation(() => {
      // The error is expected, keep it out of the test output
    })
    const controller = new TutorialController([tutorial], settings, env)
    controller.restart('main')
    await jest.runAllTimersAsync()
    expect(notifyError).toHaveBeenCalled()
    expect(startInFreshSession).toHaveBeenCalledWith('main')
  })
})
