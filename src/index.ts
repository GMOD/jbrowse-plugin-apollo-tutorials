import Plugin from '@jbrowse/core/Plugin'
import type PluginManager from '@jbrowse/core/PluginManager'
import {
  type AnyConfigurationModel,
  readConfObject,
} from '@jbrowse/core/configuration'
import { isAbstractMenuManager } from '@jbrowse/core/util'
import SchoolIcon from '@mui/icons-material/School'
import { reaction } from 'mobx'

import { TutorialController } from './TutorialController'
import { createApolloIntegration } from './apollo/integration'
import { type TutorialSettings, TutorialsConfigurationSchema } from './config'
import {
  type TutorialIntegration,
  attachIntegrations,
  cleanUpIntegrations,
} from './integrations'
import { mountCard } from './mountCard'
import { collectTutorials, selectTutorials } from './registry'
import { type TutorialSession, closeAllViews, setUpScene } from './sessionState'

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
    (rootModel.jbrowse?.configuration?.TutorialsPlugin as
      AnyConfigurationModel | undefined) ??
    TutorialsConfigurationSchema.create({})
  return {
    enabled: readConfObject(conf, 'enabled') as boolean,
    tutorials: readConfObject(conf, 'tutorials') as string[],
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

const SHOW_TUTORIALS_LABEL = 'Tutorials'

export default class TutorialsPlugin extends Plugin {
  name = 'TutorialsPlugin'
  version = '0.1.0'
  configurationSchema = TutorialsConfigurationSchema

  private pluginManager: PluginManager | undefined
  private controller: TutorialController | undefined
  /** Tutorial to open once the fresh session replacing this one is ready */
  private pendingFreshStart: string | undefined
  /** Whether the item in Apollo's menu has been added */
  private apolloMenuAdded = false
  /**
   * Support for other plugins. Each does nothing until its plugin shows up in
   * the session.
   */
  private readonly integrations: TutorialIntegration[] = [
    createApolloIntegration({
      onAvailable: () => {
        this.addApolloMenuItem()
      },
    }),
  ]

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
    rootModel.appendToMenu('Help', {
      label: SHOW_TUTORIALS_LABEL,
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

  /**
   * Apollo users are used to finding the tutorials in Apollo's menu, so add
   * them there too once Apollo shows up. Not added before then, since that
   * would create an "Apollo" menu in a JBrowse without Apollo.
   */
  private addApolloMenuItem() {
    const rootModel = this.pluginManager?.rootModel
    if (this.apolloMenuAdded || !isAbstractMenuManager(rootModel)) {
      return
    }
    this.apolloMenuAdded = true
    rootModel.appendToMenu('Apollo', {
      label: 'Show tutorials',
      icon: SchoolIcon,
      onClick: () => {
        this.controller?.show()
      },
    })
  }

  private attachToSession(rootModel: RootModelLike, session: TutorialSession) {
    const { pluginManager, integrations } = this
    if (!pluginManager) {
      return
    }
    const settings = readSettings(rootModel)
    const allTutorials = collectTutorials(pluginManager, {
      pluginManager,
      session,
    })
    if (allTutorials.length === 0) {
      console.warn(
        'Tutorials: no tutorials are registered. Load a tutorial plugin alongside this one.',
      )
    }
    const { selected, unknownIds } = selectTutorials(
      allTutorials,
      settings.tutorials,
    )
    if (unknownIds.length > 0) {
      console.warn(
        `Tutorials: unknown tutorial IDs in the "tutorials" setting: ${unknownIds.join(', ')}. Known IDs: ${allTutorials.map((t) => t.id).join(', ')}`,
      )
    }
    const controller = new TutorialController(selected, settings, {
      subscribe: (listener) =>
        attachIntegrations(integrations, session, listener),
      checkState: (isComplete) => isComplete(session),
      setUpScene: (scene) => setUpScene(session, scene),
      cleanUp: (created) => cleanUpIntegrations(integrations, session, created),
      startInFreshSession: (tutorialId) => {
        this.startInFreshSession(rootModel, tutorialId)
      },
      notifyError: (message) => {
        session.notify(message, 'error')
      },
    })
    this.controller = controller
    const unmount = mountCard(session, controller)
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
    return () => {
      controller.dispose()
      if (this.controller === controller) {
        this.controller = undefined
      }
      unmount()
    }
  }
}
