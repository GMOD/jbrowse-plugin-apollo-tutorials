import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { action, observable } from 'mobx'

import {
  ADVANCE_DELAY_MS,
  PAGE_CHECK_INTERVAL_MS,
  TutorialController,
  type TutorialEnvironment,
} from './TutorialController'
import type { TutorialSettings } from './config'
import type { EmitEvent, TutorialEvent } from './integrations'
import type { Tutorial, TutorialStep } from './types'

/** A made-up integration's event, standing in for Apollo's */
interface EditEvent extends TutorialEvent {
  source: 'test'
  kind: 'edit' | 'undo'
  name: string
}

function isEdit(event: TutorialEvent, name: string) {
  if (event.source !== 'test') {
    return false
  }
  const edit = event as EditEvent
  return edit.kind === 'edit' && edit.name === name
}

const settings: TutorialSettings = {
  enabled: true,
  tutorials: [],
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
      type: 'event',
      matches: (event) => isEdit(event, 'drag'),
    },
  },
  {
    id: 'undo',
    title: 'Undo',
    Body,
    completion: {
      type: 'event',
      matches: (event) => (event as EditEvent).kind === 'undo',
    },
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
  const state = observable({ trackShown: false })
  const listeners = new Set<EmitEvent>()
  const cleanUp = jest.fn<TutorialEnvironment['cleanUp']>(() =>
    Promise.resolve(),
  )
  const startInFreshSession =
    jest.fn<TutorialEnvironment['startInFreshSession']>()
  const notifyError = jest.fn<TutorialEnvironment['notifyError']>()
  const env: TutorialEnvironment = {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    checkState: (isComplete) => isComplete(state as never),
    setUpScene: () => Promise.resolve(),
    cleanUp,
    startInFreshSession,
    notifyError,
  }
  const emit = (event: EditEvent, created?: unknown[]) => {
    for (const listener of listeners) {
      listener(event, created)
    }
  }
  return {
    env,
    cleanUp,
    startInFreshSession,
    notifyError,
    listenerCount: () => listeners.size,
    showTrack: action(() => {
      state.trackShown = true
    }),
    edit: (name: string, created?: unknown[]) => {
      emit({ source: 'test', kind: 'edit', name }, created)
    },
    undo: () => {
      emit({ source: 'test', kind: 'undo', name: '' })
    },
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
    const { env, showTrack, edit, undo } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    controller.start('main')
    controller.next()
    expect(controller.currentStep?.id).toBe('track')

    showTrack()
    expect(controller.stepComplete).toBe(true)
    jest.advanceTimersByTime(ADVANCE_DELAY_MS)
    expect(controller.currentStep?.id).toBe('drag')

    // An event that doesn't match the step is ignored
    edit('rename')
    expect(controller.stepComplete).toBe(false)
    edit('drag')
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
    const { env, edit } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    controller.start('main')
    controller.goTo(2)
    edit('drag')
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

  it('ignores events while closed', () => {
    const { env, edit } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    controller.start('main')
    controller.goTo(2)
    controller.close()
    edit('drag')
    expect(controller.stepComplete).toBe(false)
  })

  it('stops listening when disposed', () => {
    const { env, listenerCount } = makeEnvironment()
    const controller = new TutorialController([tutorial], settings, env)
    expect(listenerCount()).toBe(1)
    controller.dispose()
    expect(listenerCount()).toBe(0)
  })

  it('restarts a tutorial that was started before', async () => {
    const { env, edit, cleanUp, startInFreshSession } = makeEnvironment()
    const gene = { id: 'gene1' }
    const controller = new TutorialController([tutorial, other], settings, env)
    controller.start('main')
    expect(controller.hasCreatedRecords('main')).toBe(false)
    edit('add', [gene])
    // The same record twice is kept once
    edit('add-again', [{ id: 'gene1' }])
    expect(controller.hasCreatedRecords('main')).toBe(true)
    controller.showList()

    // What's made outside a running tutorial isn't recorded
    edit('add', [{ id: 'mine' }])

    // A reload keeps the record
    const reloaded = new TutorialController([tutorial, other], settings, env)
    expect(reloaded.hasStarted('main')).toBe(true)
    expect(reloaded.hasStarted('other')).toBe(false)
    expect(reloaded.hasCreatedRecords('main')).toBe(true)
    reloaded.start('main')
    expect(reloaded.restarting).toBe(true)
    expect(cleanUp).toHaveBeenCalledWith({ test: [gene] })
    await jest.runAllTimersAsync()
    expect(reloaded.restarting).toBe(false)
    expect(reloaded.hasCreatedRecords('main')).toBe(false)
    expect(startInFreshSession).toHaveBeenCalledWith('main')

    // The new session's controller starts it fresh, with nothing to clean up
    const fresh = new TutorialController([tutorial, other], settings, env)
    fresh.start('main', { fresh: true })
    expect(fresh.currentStep?.id).toBe('welcome')
    fresh.restart('main')
    await jest.runAllTimersAsync()
    expect(cleanUp).toHaveBeenCalledTimes(1)
    expect(startInFreshSession).toHaveBeenCalledTimes(2)
  })

  it('starts fresh even if cleaning up fails, and keeps the records', async () => {
    const { env, edit, cleanUp, notifyError, startInFreshSession } =
      makeEnvironment()
    cleanUp.mockImplementation(() => Promise.reject(new Error('blocked')))
    jest.spyOn(console, 'error').mockImplementation(() => {
      // The error is expected, keep it out of the test output
    })
    const controller = new TutorialController([tutorial], settings, env)
    controller.start('main')
    edit('add', [{ id: 'gene1' }])
    controller.restart('main')
    await jest.runAllTimersAsync()
    expect(notifyError).toHaveBeenCalled()
    expect(startInFreshSession).toHaveBeenCalledWith('main')
    expect(controller.hasCreatedRecords('main')).toBe(true)
  })
})
