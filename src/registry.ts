import type PluginManager from '@jbrowse/core/PluginManager'

import type { TutorialSession } from './sessionState'
import type { Tutorial } from './types'

/**
 * The JBrowse extension point that tutorial plugins add their tutorials to.
 * Use `registerTutorials` rather than adding to it directly.
 */
export const TUTORIALS_EXTENSION_POINT = 'ApolloTutorials-Tutorials'

/** What a tutorial factory gets when the tutorials are collected */
export interface TutorialContext {
  pluginManager: PluginManager
  /** The session the tutorials will run in */
  session: TutorialSession
}

export type TutorialProvider =
  readonly Tutorial[] | ((context: TutorialContext) => readonly Tutorial[])

/**
 * Offer tutorials in the Apollo tutorial card. Call this from a plugin's
 * `install()`. Pass a function to build the tutorials when a session starts,
 * for example to read the plugin's configuration.
 */
export function registerTutorials(
  pluginManager: PluginManager,
  provider: TutorialProvider,
) {
  pluginManager.addToExtensionPoint<Tutorial[]>(
    TUTORIALS_EXTENSION_POINT,
    (tutorials, props) => {
      const added =
        typeof provider === 'function'
          ? provider(props as unknown as TutorialContext)
          : provider
      return [...tutorials, ...added]
    },
  )
}

/**
 * Every registered tutorial, in the order the plugins registered them. A
 * tutorial whose ID is already taken is reported and skipped.
 */
export function collectTutorials(
  pluginManager: PluginManager,
  context: TutorialContext,
): Tutorial[] {
  const tutorials = pluginManager.evaluateExtensionPoint(
    TUTORIALS_EXTENSION_POINT,
    [],
    context as unknown as Record<string, unknown>,
  ) as Tutorial[]
  return dedupeTutorials(tutorials)
}

export function dedupeTutorials(tutorials: readonly Tutorial[]): Tutorial[] {
  const seen = new Set<string>()
  const unique: Tutorial[] = []
  for (const tutorial of tutorials) {
    if (seen.has(tutorial.id)) {
      console.warn(
        `Apollo tutorial: more than one tutorial has the ID "${tutorial.id}". Only the first is offered.`,
      )
      continue
    }
    seen.add(tutorial.id)
    unique.push(tutorial)
  }
  return unique
}

/**
 * The tutorials to offer. An empty list of IDs offers all of them. Unknown IDs
 * are reported and skipped.
 */
export function selectTutorials(
  tutorials: Tutorial[],
  ids: string[],
): { selected: Tutorial[]; unknownIds: string[] } {
  if (ids.length === 0) {
    return { selected: tutorials, unknownIds: [] }
  }
  const byId = new Map(tutorials.map((tutorial) => [tutorial.id, tutorial]))
  const selected: Tutorial[] = []
  const unknownIds: string[] = []
  for (const id of ids) {
    const tutorial = byId.get(id)
    if (tutorial) {
      selected.push(tutorial)
    } else {
      unknownIds.push(id)
    }
  }
  return { selected, unknownIds }
}
