import type { TutorialSession } from './sessionState'

/**
 * Something that happened in the session that a step can wait for. JBrowse
 * itself has no such events. Integrations with other plugins, such as Apollo,
 * add them, and extend this with their own fields.
 */
export interface TutorialEvent {
  /** The integration that sent the event, such as "apollo" */
  source: string
}

/**
 * Records of what a running tutorial created, by integration source, so that
 * starting the tutorial over can remove it. Each integration decides what its
 * records are.
 */
export type CreatedRecords = Record<string, unknown[]>

export type EmitEvent = (event: TutorialEvent, created?: unknown[]) => void

/**
 * Support for another JBrowse plugin. The tutorial plugin works without it,
 * and an integration only does something once its plugin shows up in the
 * session.
 */
export interface TutorialIntegration {
  /** Unique name, used as `TutorialEvent.source` and in `CreatedRecords` */
  source: string
  /**
   * Start watching the session. May wait for its plugin to appear. `emit`
   * sends an event to the running step and records what it created. Returns a
   * function that stops watching.
   */
  attach(session: TutorialSession, emit: EmitEvent): () => void
  /**
   * Remove what a tutorial created, given the records `attach` emitted. Called
   * when a tutorial is started over, before the session is replaced.
   */
  cleanUp?(session: TutorialSession, created: unknown[]): Promise<void>
}

/** Attach every integration, returning a function that detaches them all */
export function attachIntegrations(
  integrations: readonly TutorialIntegration[],
  session: TutorialSession,
  emit: EmitEvent,
) {
  const detachers = integrations.map((integration) =>
    integration.attach(session, emit),
  )
  return () => {
    for (const detach of detachers) {
      detach()
    }
  }
}

/**
 * Hand each integration its records to clean up. Records for an integration
 * that isn't loaded are left alone. Every integration runs even if one fails,
 * and then the first error is thrown.
 */
export async function cleanUpIntegrations(
  integrations: readonly TutorialIntegration[],
  session: TutorialSession,
  created: CreatedRecords,
) {
  const results = await Promise.allSettled(
    integrations.map(async (integration) => {
      const records = created[integration.source] ?? []
      if (records.length > 0 && integration.cleanUp) {
        await integration.cleanUp(session, records)
      }
    }),
  )
  for (const result of results) {
    if (result.status === 'rejected') {
      throw result.reason
    }
  }
}
