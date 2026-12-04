import type PluginManager from '@jbrowse/core/PluginManager'
import { describe, expect, it, jest } from '@jest/globals'

import {
  type TutorialContext,
  collectTutorials,
  registerTutorials,
  selectTutorials,
} from './registry'
import type { Tutorial } from './types'

function makeTutorial(id: string, title = id): Tutorial {
  return { id, title, description: '', steps: [] }
}

/** Just the extension point part of PluginManager */
function makePluginManager() {
  const callbacks: ((value: unknown, props: unknown) => unknown)[] = []
  return {
    addToExtensionPoint(
      _name: string,
      callback: (value: unknown, props: unknown) => unknown,
    ) {
      callbacks.push(callback)
    },
    evaluateExtensionPoint(_name: string, value: unknown, props: unknown) {
      let result = value
      for (const callback of callbacks) {
        result = callback(result, props)
      }
      return result
    },
  } as unknown as PluginManager
}

describe('registry', () => {
  it('collects tutorials from every plugin, in order', () => {
    const pluginManager = makePluginManager()
    const context = { pluginManager, session: {} } as TutorialContext
    registerTutorials(pluginManager, [makeTutorial('a'), makeTutorial('b')])
    const factory = jest.fn((ctx: TutorialContext) => {
      expect(ctx).toBe(context)
      return [makeTutorial('c')]
    })
    registerTutorials(pluginManager, factory)
    const ids = collectTutorials(pluginManager, context).map((t) => t.id)
    expect(ids).toEqual(['a', 'b', 'c'])
    expect(factory).toHaveBeenCalledTimes(1)
  })

  it('keeps the first of tutorials that share an ID', () => {
    const warn = jest.spyOn(console, 'warn').mockReturnValue()
    const pluginManager = makePluginManager()
    registerTutorials(pluginManager, [makeTutorial('a', 'first')])
    registerTutorials(pluginManager, [makeTutorial('a', 'second')])
    const tutorials = collectTutorials(pluginManager, {
      pluginManager,
      session: {},
    } as TutorialContext)
    expect(tutorials.map((t) => t.title)).toEqual(['first'])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('selects tutorials by ID, in the given order', () => {
    const tutorials = ['a', 'b', 'c'].map((id) => makeTutorial(id))
    expect(selectTutorials(tutorials, []).selected).toBe(tutorials)
    const { selected, unknownIds } = selectTutorials(tutorials, ['c', 'x', 'a'])
    expect(selected.map((tutorial) => tutorial.id)).toEqual(['c', 'a'])
    expect(unknownIds).toEqual(['x'])
  })
})
