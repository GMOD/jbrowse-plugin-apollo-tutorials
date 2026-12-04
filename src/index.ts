import Plugin from '@jbrowse/core/Plugin'
import type PluginManager from '@jbrowse/core/PluginManager'
import {
  type AnyConfigurationModel,
  readConfObject,
} from '@jbrowse/core/configuration'
import { isAbstractMenuManager } from '@jbrowse/core/util'
import SchoolIcon from '@mui/icons-material/School'
import { reaction, when } from 'mobx'

import { TutorialController } from './TutorialController'
import {
  ApolloTutorialsConfigurationSchema,
  type TutorialSettings,
} from './config'
import { deleteLocalFeatures } from './localAnnotations'
import { mountCard } from './mountCard'
import { collectTutorials, selectTutorials } from './registry'
import {
  type TutorialSession,
  closeAllViews,
  getApolloDataStore,
  getChangeStacks,
  setUpScene,
} from './sessionState'

interface RootModelLike {
  session?: TutorialSession
  jbrowse?: { configuration?: Record<string, unknown> }
  /** Replaces the session with the config's default session (JBrowse Web) */
  setDefaultSession?: () => void
}

function readSettings(rootModel: RootModelLike): TutorialSettings {
  // JBrowse adds a plugin's config slot to the root config, but fall back to
  // the defaults if it is missing
  const conf =
    (rootModel.jbrowse?.configuration?.ApolloTutorialsPlugin as
      AnyConfigurationModel | undefined) ??
    ApolloTutorialsConfigurationSchema.create({})
  return {
    enabled: readConfObject(conf, 'enabled') as boolean,
    tutorials: readConfObject(conf, 'tutorials') as string[],
    userGuideUrl: readConfObject(conf, 'userGuideUrl') as string,
    skipAutoStartUrlParams: readConfObject(
      conf,
      'skipAutoStartUrlParams',
    ) as string[],
    storageKey: readConfObject(conf, 'storageKey') as string,
  }
}

/**
 * Whether the visitor followed a link to a specific example, such as a "Try it
 * out" link in the user guide, so the tutorial shouldn't pop up over it
 */
function urlHasAnyParam(params: string[]) {
  try {
    const { searchParams } = new URL(globalThis.location.href)
    return params.some((param) => searchParams.has(param))
  } catch {
    return false
  }
}

export default class ApolloTutorialsPlugin extends Plugin {
  name = 'ApolloTutorialsPlugin'
  version = '0.1.0'
  configurationSchema = ApolloTutorialsConfigurationSchema

  private pluginManager: PluginManager | undefined
  private controller: TutorialController | undefined
  /** Tutorial to open once the fresh session replacing this one is ready */
  private pendingFreshStart: string | undefined

  install(_pluginManager: PluginManager) {
    // Nothing to register. Tutorial plugins add their tutorials in their own
    // install() with registerTutorials(), and they are collected once a
    // session is ready, so the order plugins load in doesn't matter.
  }

  configure(pluginManager: PluginManager) {
    this.pluginManager = pluginManager
    const { rootModel } = pluginManager
    if (!rootModel || !isAbstractMenuManager(rootModel)) {
      return
    }
    rootModel.appendToMenu('Apollo', {
      label: 'Show tutorial',
      icon: SchoolIcon,
      onClick: () => {
        this.controller?.show()
      },
    })

    let teardown: (() => void) | undefined
    // Start over whenever the session is replaced (new session, session
    // import, etc.)
    reaction(
      () => (rootModel as unknown as RootModelLike).session,
      (session) => {
        teardown?.()
        teardown = session
          ? this.attachToSession(rootModel as unknown as RootModelLike, session)
          : undefined
      },
      { fireImmediately: true },
    )
  }

  /**
   * Replace the session with the default one, then open the tutorial in it.
   * The session reaction in configure() attaches a new controller, which picks
   * up `pendingFreshStart`.
   */
  private startInFreshSession(rootModel: RootModelLike, tutorialId: string) {
    if (!rootModel.setDefaultSession) {
      // No way to replace the session here, so start in the current one
      this.controller?.start(tutorialId, { fresh: true })
      return
    }
    const { session } = rootModel
    if (session) {
      closeAllViews(session)
    }
    this.pendingFreshStart = tutorialId
    // Let React unmount the closed views before the session is replaced
    setTimeout(() => {
      try {
        rootModel.setDefaultSession?.()
      } catch (error) {
        console.error(error)
        this.pendingFreshStart = undefined
        this.controller?.start(tutorialId, { fresh: true })
      }
    }, 0)
  }

  private attachToSession(rootModel: RootModelLike, session: TutorialSession) {
    let disposed = false
    let unmount: (() => void) | undefined
    // Wait for Apollo to add its data store to the session
    const readyDisposer = when(
      () => getApolloDataStore(session) !== undefined,
      () => {
        const { pluginManager } = this
        if (disposed || !pluginManager) {
          return
        }
        const settings = readSettings(rootModel)
        const allTutorials = collectTutorials(pluginManager, {
          pluginManager,
          session,
        })
        if (allTutorials.length === 0) {
          console.warn(
            'Apollo tutorial: no tutorials are registered. Load a tutorial plugin, such as ApolloDemoTutorials.',
          )
        }
        const { selected, unknownIds } = selectTutorials(
          allTutorials,
          settings.tutorials,
        )
        if (unknownIds.length > 0) {
          console.warn(
            `Apollo tutorial: unknown tutorial IDs in the "tutorials" setting: ${unknownIds.join(', ')}. Known IDs: ${allTutorials.map((t) => t.id).join(', ')}`,
          )
        }
        const controller = new TutorialController(selected, settings, {
          getChangeCount: () => getApolloDataStore(session)?.changeCount ?? 0,
          getChangeStacks: () => getChangeStacks(session),
          checkState: (isComplete) => isComplete(session),
          setUpScene: (scene) => setUpScene(session, scene),
          deleteFeatures: (features) => deleteLocalFeatures(session, features),
          startInFreshSession: (tutorialId) => {
            this.startInFreshSession(rootModel, tutorialId)
          },
          notifyError: (message) => {
            session.notify(message, 'error')
          },
        })
        this.controller = controller
        unmount = mountCard(session, controller)
        const { pendingFreshStart } = this
        this.pendingFreshStart = undefined
        if (
          pendingFreshStart &&
          selected.some((tutorial) => tutorial.id === pendingFreshStart)
        ) {
          controller.start(pendingFreshStart, { fresh: true })
        } else if (!urlHasAnyParam(settings.skipAutoStartUrlParams)) {
          controller.autoStart()
        }
      },
    )
    return () => {
      disposed = true
      readyDisposer()
      this.controller?.dispose()
      this.controller = undefined
      unmount?.()
    }
  }
}
